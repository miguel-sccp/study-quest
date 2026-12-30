import { describe, expect, it } from 'vitest';
import { buildQuestion, grade, matchAnswer, type Question } from '../src';

/** O que apareceu na lição medida em 27/12/2026 às 14h10, com a versão da pergunta de explicação no ar. */

const base = { lessonId: 'l1', unitId: 'u1', conceptIds: ['c1'], sourceRefs: [] };
const ok = (given: string, accepted: string) => matchAnswer(given, [accepted]).match !== 'none';

describe('fórmula digitada no teclado', () => {
  it('vale igual à escrita com sinais e números pequenos', () => {
    for (const [given, accepted] of [
      ['H+', 'H⁺'], ['h+', 'H⁺'], ['2e-', '2 e⁻'], ['2 e-', '2 e⁻'], ['e-', 'e⁻'], ['NADP+', 'NADP⁺'], ['Ca2+', 'Ca²⁺'], ['Ca+2', 'Ca²⁺'], ['Ca^2+', 'Ca²⁺'], ['Na+', 'Na⁺'], ['Cl-', 'Cl⁻'],
      ['SO4 2-', 'SO₄²⁻'], ['SO4-2', 'SO₄²⁻'], ['4H+', '4 H⁺'], ['H⁺', 'H+'], ['CO2', 'CO₂'], ['Fe3+', '$Fe^{3+}$'], ['OH-', 'OH⁻'],
    ] as const) expect(ok(given, accepted), `${given} = ${accepted}`).toBe(true);
    // Sem a carga, quase todo professor aceita NAD e NADP; o app avisa a grafia.
    expect(matchAnswer('NADP', ['NADP⁺']).match).toBe('typo');
  });
  it('outra substância, outra carga ou outra quantidade continua errada', () => {
    for (const [given, accepted] of [
      ['NADPH', 'NADP⁺'], ['NADP+', 'NADPH'], ['NADP', 'NADPH'], ['H', 'H⁺'], ['H-', 'H⁺'], ['H2', 'H⁺'], ['Fe2+', 'Fe³⁺'], ['Fe', 'Fe³⁺'], ['Ca', 'Ca²⁺'], ['Ca+', 'Ca²⁺'], ['e-', '2 e⁻'], ['4e-', '2 e⁻'], ['CO', 'CO₂'], ['SO3 2-', 'SO₄²⁻'], ['ADP', 'ATP'],
    ] as const) expect(ok(given, accepted), `${given} ≠ ${accepted}`).toBe(false);
    expect(ok('mitocondira', 'mitocôndria')).toBe(true);
  });
});

describe('lacunas que são parcelas da mesma soma', () => {
  const nadph = buildQuestion({ type: 'fill_blank', prompt: 'Complete a equação da redução do NADP⁺.', template: 'NADP⁺ + {{0}} + {{1}} → NADPH', blanks: [['2 e⁻', '2 elétrons'], ['H⁺', 'próton']] }, base) as Extract<Question, { type: 'fill_blank' }>;
  const g = (q: Question, ...values: string[]) => grade(q, { type: 'fill_blank', values });
  it('valem em qualquer ordem', () => {
    expect(g(nadph, '2e-', 'H+').correct).toBe(true);
    expect(g(nadph, 'H+', '2 elétrons').correct).toBe(true);
    expect(g(nadph, 'próton', '2e-').correct).toBe(true);
    expect(g(nadph, 'H+', 'H+').score).toBe(0.5);
    expect(g(nadph, 'H+', 'ATP').correct).toBe(false);
  });
  it('fora da soma, ou com a ordem pedida, cada uma no seu lugar', () => {
    const make = (prompt: string, template: string) => buildQuestion({ type: 'fill_blank', prompt, template, blanks: [['glicose'], ['oxigênio']] }, base);
    expect(g(make('Complete.', 'A respiração junta {{0}} e {{1}}.'), 'oxigênio', 'glicose').correct).toBe(false);
    expect(g(make('Complete.', '{{0}} → {{1}}'), 'oxigênio', 'glicose').correct).toBe(false);
    expect(g(make('Complete.', '3 {{0}} + {{1}} → água'), 'oxigênio', 'glicose').correct).toBe(false);
    expect(g(make('Complete.', '{{0}} + {{1}} · 2 → água'), 'oxigênio', 'glicose').correct).toBe(false);
    expect(g(make('Complete com o combustível e o gás, nesta ordem.', '{{0}} + {{1}} → água'), 'oxigênio', 'glicose').correct).toBe(false);
    expect(g(make('Complete.', '{{0}} + {{1}} → água'), 'oxigênio', 'glicose').correct).toBe(true);
  });
});

describe('associação com dois lados iguais', () => {
  const pairs = [['Clorofila a', 'azul‑violeta e vermelho'], ['Clorofila b', 'vermelho e azul‑violeta'], ['Carotenoides', 'azul e violeta']];
  it('a questão nova é recusada', () => {
    expect(() => buildQuestion({ type: 'matching', prompt: 'Associe cada pigmento ao que ele absorve.', pairs }, base)).toThrow(/repetidas/);
    expect(() => buildQuestion({ type: 'matching', prompt: 'Associe cada pigmento ao que ele absorve.', pairs: [pairs[0], pairs[2]] }, base)).not.toThrow();
  });
  it('na que já estava guardada, os dois valem', () => {
    const one = buildQuestion({ type: 'matching', prompt: 'Associe.', pairs: [pairs[0], pairs[2]] }, base) as Extract<Question, { type: 'matching' }>;
    const old: Question = { ...one, pairs: pairs.map(([left, right]) => ({ left: left!, right: right! })) };
    const [a, b, c] = pairs.map((p) => p[1]!);
    expect(grade(old, { type: 'matching', rightForLeft: [b!, a!, c!] }).correct).toBe(true);
    expect(grade(old, { type: 'matching', rightForLeft: [c!, a!, b!] }).correct).toBe(false);
  });
});
