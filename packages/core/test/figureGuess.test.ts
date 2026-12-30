import { describe, expect, it } from 'vitest';
import { addMissingFigures, blankTemplateToMarkdown, buildQuestion, expectedAnswerText, figureFromStatement, grade, tidyMath, type Question } from '../src';

type Raw = Record<string, unknown>;
const base = { lessonId: 'l1', unitId: 'u1', conceptIds: ['c1'], sourceRefs: [] };
const make = (q: Raw): Question => buildQuestion({ explanation: '', ...q }, base);
const num = (prompt: string, answer: number, more: Raw = {}) => make({ type: 'numeric', prompt, answer, ...more });

describe('a IA não mandou imagem, mas o enunciado traz as medidas', () => {
  it.each<[string, number, Raw]>([
    ['Calcule a hipotenusa de um triângulo cujos catetos medem 6 cm e 8 cm.', 10, { kind: 'right_triangle', legs: [6, 8], hyp: null, unit: 'cm' }],
    ['Em um triângulo retângulo, a hipotenusa mede 13 m e um dos catetos mede 5 m. Quanto mede o outro cateto?', 12, { kind: 'right_triangle', legs: [5, null], hyp: 13, unit: 'm' }],
    ['Um triângulo retângulo tem catetos de $9\\text{ cm}$ e $12\\text{ cm}$. Qual é a sua área?', 54, { kind: 'right_triangle', legs: [9, 12], hyp: null, unit: 'cm' }],
    ['Qual é a área de um retângulo de base 8 m e altura 5 m?', 40, { kind: 'rectangle', width: 8, height: 5, unit: 'm' }],
    ['Um retângulo tem altura de 5 m e base de 8 m. Qual é o perímetro?', 26, { kind: 'rectangle', width: 8, height: 5, unit: 'm' }],
    ['Qual é a área de um círculo de raio 5 cm? Use π = 3,14.', 78.5, { kind: 'circle', radius: 5, unit: 'cm' }],
    ['Um triângulo tem ângulos de 50° e 60°. Quanto mede o terceiro ângulo?', 70, { kind: 'angles', values: [50, 60, null] }],
    ['Dois resistores de 4 Ω e 2 Ω estão ligados em série a uma fonte de 12 V. Qual é a corrente?', 2, { kind: 'circuit', mode: 'series', ohms: [4, 2], volts: 12 }],
    ['Calcule o coeficiente angular da reta que passa pelos pontos (‑1,3) e (3,‑5).', -2, { kind: 'graph', a: 0, b: -2, c: 1 }],
    ['Qual é o coeficiente linear da função y = 4x + 7?', 7, { kind: 'graph', a: 0, b: 4, c: 7 }],
    ['Dada a função $f(x) = 2x - 6$, qual é a raiz?', 3, { kind: 'graph', a: 0, b: 2, c: -6 }],
    ['Na reta y = -0,5x + 1, qual é o valor de f(2)?', 0, { kind: 'graph', a: 0, b: -0.5, c: 1 }],
    ['Qual é o valor mínimo de f(x) = x^2 - 4x + 3?', -1, { kind: 'graph', a: 1, b: -4, c: 3 }],
  ])('desenha: %s', (prompt, answer, figure) => {
    expect(figureFromStatement(num(prompt, answer))).toEqual(figure);
  });

  it.each<[string, Question]>([
    ['gabarito que não bate', num('Calcule a hipotenusa de um triângulo cujos catetos medem 6 cm e 8 cm.', 14)],
    ['unidades diferentes', num('Um triângulo retângulo tem catetos de 6 cm e 8 m. Quanto mede a hipotenusa?', 10)],
    ['medida que já é área', num('Um retângulo tem área de 40 m² e base de 8 m. Qual é a altura?', 5)],
    ['três medidas e pergunta de sim ou não', make({ type: 'multiple_choice', prompt: 'A combinação 5 cm, 12 cm e 13 cm forma um triângulo retângulo?', options: ['Sim', 'Não'], correct: [0] })],
    ['volume não é figura plana', num('Um cilindro tem base circular de raio 5 cm. Qual é a área da base?', 78.54, { tolerance: 0.1 })],
    ['número que não é medida', num('Comprei 3 cadernos de 8 reais. Quanto paguei?', 24)],
    ['gráfico: gabarito que não bate', num('Qual é o coeficiente linear da função y = 4x + 7?', 4)],
    ['gráfico: duas funções', num('Dadas as retas y = 2x + 1 e y = 3x + 1, qual é o coeficiente linear das duas?', 1)],
    ['gráfico: expressão que o app não lê', num('Qual é o coeficiente angular da reta y = 3x/2 + 1?', 3)],
    ['gráfico: conta depois da fórmula', num('Qual é o coeficiente angular da reta y = x * 3 + 1?', 1)],
    ['gráfico: falta uma letra', num('A reta y = 3x + b passa por (1,5). Qual é o coeficiente linear?', 2)],
    ['gráfico: reta em pé', num('Qual é a inclinação da reta que passa pelos pontos (2,1) e (2,5)?', 0)],
    ['gráfico: pontos sem reta', num('Qual é a distância entre os pontos (0,0) e (3,4)?', 5)],
    ['ângulo externo', num('Um triângulo tem ângulos de 50° e 60°. Quanto mede o ângulo externo do terceiro vértice?', 110)],
  ])('não desenha: %s', (_, q) => {
    expect(figureFromStatement(q)).toBeNull();
  });

  it('no máximo 3 por lição, sem repetir o desenho nem trocar a imagem da IA', () => {
    const legs = (a: number, b: number, c: number) => num(`Um triângulo retângulo tem catetos de ${a} cm e ${b} cm. Quanto mede a hipotenusa?`, c);
    const ai = { ...legs(6, 8, 10), figure: { kind: 'right_triangle', legs: [6, 8], hyp: null, unit: 'cm' } } as Question;
    const out = addMissingFigures([ai, legs(6, 8, 10), legs(9, 12, 15), legs(5, 12, 13), legs(8, 15, 17)]);
    expect(out.map((q) => !!q.figure)).toEqual([true, false, true, true, false]);
    expect(out[0]).toBe(ai);
  });
});

describe('potência em LaTeX sem cifrão', () => {
  const q = make({ type: 'fill_blank', prompt: 'Complete a fórmula do teorema.', template: 'c^{2} = {{0}}', blanks: [['a^{2} + b^{2}']] }) as Extract<Question, { type: 'fill_blank' }>;
  // Lição já guardada, do jeito que a IA mandava antes.
  const old: Question = { ...q, template: 'c^{2} = {{0}}', blanks: [{ accepted: ['a^{2} + b^{2}'] }] };
  it.each(['a² + b²', 'a²+b²', 'a^2 + b^2', 'a^{2}+b^{2}'])('aceita %s', (text) => {
    for (const x of [q, old]) expect(grade(x, { type: 'fill_blank', values: [text] }).correct).toBe(true);
  });
  it.each(['a² - b²', 'a + b', 'a³ + b³', '2a + 2b', 'a2 + b2'])('recusa %s', (text) => {
    for (const x of [q, old]) expect(grade(x, { type: 'fill_blank', values: [text] }).correct).toBe(false);
  });
  it('o aluno lê c², não c^{2}', () => {
    expect(blankTemplateToMarkdown(old.template, 1, '____')).toBe('c² = ____');
    expect(expectedAnswerText(old)).toBe('a² + b²');
    expect(grade(old, { type: 'fill_blank', values: ['x'] }).feedback.join()).not.toContain('^{');
    expect(tidyMath('Os quadrados 5^{2}+12^{2}=25+144=169')).toBe('Os quadrados 5²+12²=25+144=169');
    expect(tidyMath('$a^{2}$ e `x^{2}`')).toBe('$a^{2}$ e $x^{2}$');
    expect(tidyMath('O íon Ca^{2+}')).toContain('^{2+}');
  });
});

it('resposta da IA com hífen que não quebra linha aceita o menos do teclado', () => {
  const q = make({ type: 'fill_blank', prompt: 'Complete:', template: '2 - 7 = {{0}}', blanks: [['\u20115']] });
  expect(grade(q, { type: 'fill_blank', values: ['-5'] }).correct).toBe(true);
  expect(grade(q, { type: 'fill_blank', values: ['5'] }).correct).toBe(false);
});
