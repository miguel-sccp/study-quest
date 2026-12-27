import { describe, expect, it } from 'vitest';
import {
  alsoCorrect, buildEnemQuestionsRequest, buildEssayRequest, buildLessonRequest, buildPlacementRequest, buildQuestion, enemProblems, essayLines, factsFor, grade, hasTwoAnswers, matchAnswer,
  essentialsFor, parseEssayGrade, parsePlacementTest, tidyMath, sameExpression, sharedAnswer, subjectFacts, twoAcceptedForms, wrongFacts, type EnemQuestion, type Lesson, type Question,
} from '../src';

/** Os 7 graves do segundo teste do conselho (27/12/2026): N1 a N4 e os itens 1, 2 e 4. N4 fica em apps/desktop/src/lib/enem.test.ts. */

const base = { lessonId: 'l1', unitId: 'u1', conceptIds: ['c1'], sourceRefs: [] };
const enem = (over: Partial<EnemQuestion>): EnemQuestion => ({ area: 'natureza', topic: 'x', text: 'Enunciado longo o bastante para valer.', options: ['um', 'dois', 'três', 'quatro', 'cinco'], correct: 0, explanation: '', ...over });
const ptN = 'Na PA com a1 = 7 e r = -1, qual conta dá o 3º termo?';

describe('N1. alternativas iguais, e só uma vale', () => {
  it('reconhece a mesma conta escrita de outro jeito', () => {
    for (const [a, b] of [
      ['7 + 2·(-1)', '7 + (3-1)·(-1)'], ['$7 + 2 \\cdot (-1)$', '7 + (3 - 1) × (−1)'], ['a1 + 5r', 'a1 + (6-1)r'], ['$a_1 + 5r$', '$a_{1} + (6-1) \\cdot r$'], ['a₁ + 5r', 'a_1 + r·5'],
      ['a6 = a1 + 5r', 'a_6 = a_1 + (6-1)r'], ['a6 = a1 + 5r', 'a1 + (6 - 1)·r'], ['\\frac{1}{2}', '0,5'], ['2(x+1)', '2x + 2'], ['x^2', 'x·x'], ['x²', '$x^{2}$'], ['5 m', '5,0 m'],
    ] as const) expect(sameExpression(a, b), `${a} | ${b}`).toBe(true);
  });
  it('não junta o que é diferente nem o que não é conta', () => {
    for (const [a, b] of [
      ['7 + 2·(-1)', '7 - 2·(-1)'], ['7 + 3·(-1)', '7 + (3-1)·(-1)'], ['a1 + 5r', 'a1 + 6r'], ['a1 + 5r', 'a5 + r'], ['5 m', '5 km'], ['x = 2', 'y = 2'], ['1 e 6', '2 e 3'], ['10-20', '20-30'], ['1930-1945', '1945-1960'],
      ['AB', 'BA'], ['Aa', 'aA'], ['CO', 'OC'], ['010', '10'], ['1.500', '1,5'], ['cinco', 'cinco!'], ['(2; 3)', '(3; 2)'], ['1:2', '2:4'], ['10%', '0,1'], ['5/0', '6/0'], ['x > 2', 'x < 2'], ['H2O', 'H2O2'], ['2x = 6', 'x = 6'],
    ] as const) expect(sameExpression(a, b), `${a} | ${b}`).toBe(false);
  });
  it('a questão da lição não entra, e a que já está salva aceita as duas', () => {
    const raw = { type: 'multiple_choice', prompt: ptN, options: ['7 + 2·(-1)', '7 + (3-1)·(-1)', '7 + 3·(-1)', '7 - 2·(-1)'], correct: [1], optionFeedback: ['falta o parêntese (n-1)', '', '', ''] };
    expect(() => buildQuestion(raw, base)).toThrow(/mais de uma opção/);
    const ok = buildQuestion({ ...raw, options: ['7 + 4·(-1)', ...raw.options.slice(1)] }, base) as Extract<Question, { type: 'multiple_choice' }>;
    const saved = { ...ok, options: ok.options.map((o, i) => (i === 0 ? { ...o, text: '7 + 2·(-1)', feedback: 'falta o parêntese (n-1)' } : o)) };
    const r = grade(saved, { type: 'multiple_choice', optionIds: ['a'] });
    expect(r.correct).toBe(true);
    expect(r.feedback.join()).not.toContain('parêntese');
    expect(grade(saved, { type: 'multiple_choice', optionIds: ['b'] }).correct).toBe(true);
    for (const id of ['c', 'd']) expect(grade(saved, { type: 'multiple_choice', optionIds: [id] }).correct).toBe(false);
  });
  it('duas sequências que são PA', () => {
    const p = 'Qual das sequências é uma PA?';
    const o = ['2, 4, 8, 16', '3, 7, 11, 15', '5, 5, 5, 5', '1, 4, 9, 16'];
    expect(alsoCorrect(p, o, [1], 2)).toBe(true);
    expect(hasTwoAnswers(p, ['2, 4, 8, 16', '3, 7, 11, 15', '5, 5, 6, 5', '1, 4, 9, 16'], [1])).toBe(false);
    expect(hasTwoAnswers('Qual das sequências NÃO é uma PA?', ['3, 7, 11', '2, 4, 8', '1, 4, 9'], [1])).toBe(true);
    expect(hasTwoAnswers('Qual das sequências é uma PG?', ['3, 7, 11', '2, 4, 8', '5, 5, 5'], [1])).toBe(true);
    // Pediu algo a mais: não dá para julgar só pela sequência.
    expect(hasTwoAnswers('Qual é uma PA crescente?', o, [1])).toBe(false);
  });
  it('quando o jeito de escrever é a pergunta, não acusa', () => {
    expect(hasTwoAnswers('Qual é a forma fatorada de x² - 4?', ['(x-2)(x+2)', 'x² - 4', 'x² + 4'], [0])).toBe(false);
    expect(hasTwoAnswers('Quanto dá em notação científica?', ['3·10^2', '300', '30·10'], [0])).toBe(false);
    expect(sharedAnswer('Qual tem 3 algarismos significativos?', ['2,50', '2,5', '2'], [0])).toBe(false);
    // Duas erradas iguais entre si não atrapalham quem acerta.
    expect(sharedAnswer('Quanto é 2 + 2?', ['4', '1/2', '0,5'], [0])).toBe(false);
  });
  it('vale também no simulado e no teste de nível, e o pedido da lição avisa a IA', () => {
    expect(enemProblems(enem({ options: ['a1 + 5r', 'a1 + (6-1)r', 'a1 + 6r', 'a1', 'r'], correct: 0 }))).toHaveLength(1);
    const test = (options: string[]) => ({ prompt: 'Qual conta dá o sexto termo?', options, correct: 0, difficulty: 2 });
    expect(parsePlacementTest({ questions: [test(['a1 + 5r', 'a1 + (6-1)r', 'r']), ...[1, 2, 3].map((n) => test([`${n}`, 'x', 'y']))] })).toHaveLength(3);
    const lesson = { id: 'l', unitId: 'u', title: 'Termos da PA', conceptIds: [], sections: [] } as unknown as Lesson;
    const req = buildLessonRequest({ trackId: 't', trackTitle: 'PA', unitTitle: 'U', lesson, sourceText: '', materialId: null, pages: [], existingConcepts: [], topic: { subject: 'Matemática', goal: 'x' } });
    expect(req.system).toContain('a mesma resposta escrita de outro jeito');
  });
});

describe('N2. conta errada aceita como certa', () => {
  const num = (answer: number, over: object = {}) => buildQuestion({ type: 'numeric', prompt: 'Qual é a energia do fóton, em J?', answer, ...over }, base);
  const ok = (q: Question, text: string) => grade(q, { type: 'numeric', text }).correct;
  it('a folga acompanha o tamanho da resposta', () => {
    const q = num(3.97e-19);
    for (const s of ['9 × 10^-15', '0', '1', '3,97', '4,97 x 10^-19', '3,97 × 10^-18']) expect(ok(q, s), s).toBe(false);
    for (const s of ['3,97 × 10^-19', '3.97e-19', '4,0 × 10^-19', '3,975 x 10⁻¹⁹']) expect(ok(q, s), s).toBe(true);
  });
  it('folga absurda mandada pela IA é cortada', () => {
    const q = num(3.97e-19, { tolerance: 0.01 });
    expect(ok(q, '9 × 10^-15')).toBe(false);
    expect(ok(q, '4 × 10^-19')).toBe(true);
    expect(ok(num(5, { tolerance: 3 }), '7')).toBe(false);
    expect(ok(num(3.2, { tolerance: 0.1 }), '3,3')).toBe(true);
    expect(ok({ ...num(5, { tolerance: 3 }), origin: 'manual' }, '7')).toBe(true);
  });
  it('número comum e número grande continuam como antes', () => {
    expect(ok(num(12), '12')).toBe(true);
    expect(ok(num(12), '12,1')).toBe(false);
    expect(ok(num(0), '0')).toBe(true);
    expect(ok(num(0), '0,1')).toBe(false);
    expect(ok(num(6.02e23), '6,02 × 10^23')).toBe(true);
    expect(ok(num(0.3), '3/10')).toBe(true);
  });
});

describe('N3. redação que tirou 0 e depois 480', () => {
  const para = (n: number) => Array(n).fill('palavra').join(' ');
  const text = [44, 45, 44, 44].map(para).join('\n\n');
  const comps = (score: number) => Array(5).fill({ score, comment: 'c', improve: 'i' });
  it('quem conta as linhas é o app', () => {
    expect(essayLines(text)).toBeGreaterThanOrEqual(13);
    expect(essayLines(para(80))).toBeGreaterThanOrEqual(7);
    expect(essayLines('Curto demais.')).toBe(1);
    const req = buildEssayRequest('Cinema', text);
    expect(req.system).toContain(`${essayLines(text)} linhas`);
    expect(req.system).not.toContain('tiver menos de 7 linhas');
    expect(req.temperature).toBe(0);
  });
  it('zero por tamanho não vale; zero por fugir do tema vale', () => {
    for (const zero_reason of ['O texto tem menos de 7 linhas.', 'Texto muito curto', 'Fewer than 7 lines', 'El texto tiene menos de 7 líneas']) {
      expect(parseEssayGrade({ competencies: comps(120), zero_reason }, 14)).toMatchObject({ total: 600, zeroReason: null });
      expect(() => parseEssayGrade({ competencies: comps(0), zero_reason }, 14), zero_reason).toThrow(/linhas suficientes/);
    }
    expect(parseEssayGrade({ competencies: comps(120), zero_reason: 'Fuga total ao tema.' }, 14).total).toBe(0);
    expect(parseEssayGrade({ competencies: comps(120), zero_reason: 'Menos de 7 linhas.' }, 3).total).toBe(0);
    expect(parseEssayGrade({ competencies: comps(120), zero_reason: 'null' }, 14).total).toBe(600);
  });
});

describe('1. simulado da IA: concordância e clima', () => {
  it('"a maioria dos estudantes" aceita os dois verbos', () => {
    const text = 'Assinale a frase em que a concordância verbal está correta. Veja: "A maioria dos estudantes chegaram cedo".';
    expect(twoAcceptedForms(text)).toBe(true);
    expect(enemProblems(enem({ area: 'linguagens', text }))).toHaveLength(1);
    expect(twoAcceptedForms('A maioria dos moradores usa ônibus. Qual é a porcentagem?')).toBe(false);
    expect(twoAcceptedForms('Qual frase tem concordância verbal correta?')).toBe(false);
  });
  it('Af não é clima de monção', () => {
    expect(enemProblems(enem({ explanation: 'O clima Af é de monção, com chuva o ano todo.' }))).toHaveLength(1);
    for (const s of ['O clima Af é equatorial, sem estação seca.', 'O Am é de monção e o Af é equatorial.', 'O clima de monção é o Am.']) expect(wrongFacts(s), s).toEqual([]);
    expect(buildEnemQuestionsRequest('humanas', 5, 'x').system).toContain('Am é o de monção');
    expect(buildEnemQuestionsRequest('linguagens', 5, 'x').system).toContain('a maioria de');
    expect(buildEnemQuestionsRequest('matematica', 5, 'x').system).not.toContain('FATOS CERTOS');
  });
});

describe('2. resposta certa recusada pelo jeito de escrever', () => {
  const m = (given: string, accepted: string, context: string) => matchAnswer(given, [accepted], { context }).match;
  it('"a1 = 10" vale onde "10" vale', () => {
    for (const c of ['Na PA 10, 13, 16, o primeiro termo é {{0}}.', 'Qual é o 1º termo da PA de razão 3?', 'O valor de $a_1$ é {{0}}.', 'O valor de a₁ é {{0}}.']) expect(m('a1 = 10', '10', c), c).toBe('exact');
    expect(m('a₁ = 10', '10', 'O primeiro termo é {{0}}.')).toBe('exact');
    expect(m('r = 3', '3', 'A razão da PA 10, 13, 16 é {{0}}.')).toBe('exact');
    expect(m('a5 = 22', '22', 'Qual é o quinto termo?')).toBe('exact');
  });
  it('letra de outra coisa ou valor errado continua recusado', () => {
    expect(m('a1 = 11', '10', 'O primeiro termo é {{0}}.')).toBe('none');
    expect(m('r = 10', '10', 'Na PA de razão 3, qual é o primeiro termo?')).toBe('none');
    expect(m('a2 = 10', '10', 'O primeiro termo é {{0}}.')).toBe('none');
    expect(m('a1 = 22', '22', 'Na PA de primeiro termo 10, qual é o quinto termo?')).toBe('none');
  });
  it('"seguidos" vale no lugar de "consecutivos"', () => {
    expect(m('seguidos', 'consecutivos', 'A razão é a diferença entre dois termos {{0}}.')).toBe('exact');
    expect(m('termos seguidos', 'termos consecutivos', 'A razão é a diferença entre dois {{0}}.')).toBe('exact');
    expect(m('decresce', 'aumenta', 'Com r > 0, a PA {{0}}.')).toBe('none');
    expect(m('seguido', 'consecutivos', 'x {{0}}')).toBe('none');
    expect(m('cresce', 'aumenta', 'A PA cresce ou aumenta?')).toBe('none');
    // A palavra já está na pergunta: não é resposta.
    expect(m('seguidos', 'consecutivos', 'Termos seguidos também se chamam {{0}}.')).toBe('none');
  });
});

describe('4. conteúdo errado na lição de Biologia', () => {
  it('acusa as trocas de pigmentos e não acusa o certo', () => {
    expect(wrongFacts('A clorofila a possui um grupo aldeído no anel.')).toHaveLength(1);
    expect(wrongFacts('A clorofila b não absorve luz vermelha.')).toHaveLength(1);
    expect(wrongFacts('Os carotenoides não absorvem a luz azul.')).toHaveLength(1);
    for (const s of ['A clorofila b tem o grupo aldeído.', 'A clorofila a tem metila no lugar do aldeído da clorofila b.', 'A clorofila a não tem o grupo aldeído.', 'Os carotenoides absorvem luz azul e não absorvem o amarelo.', ...subjectFacts('fotossíntese')]) expect(wrongFacts(s), s).toEqual([]);
  });
  it('os fatos certos vão no pedido da lição e do teste de nível', () => {
    expect(factsFor('Trilha Avançada de Fotossíntese', 'Pigmentos e espectro de luz').join()).toContain('clorofila b tem o grupo aldeído');
    expect(buildPlacementRequest({ subject: 'Biologia', topic: 'Fotossíntese' }).system).toContain('podem limitar a fotossíntese');
    expect(factsFor('Equações', 'Bhaskara')).toEqual([]);
  });
  it('a questão que cobra o erro não entra; afirmação falsa sobre ele, sim', () => {
    const mc = { type: 'multiple_choice', prompt: 'Qual pigmento tem o grupo aldeído?', options: ['clorofila a', 'clorofila b'], correct: [0], explanation: 'A clorofila a tem um grupo aldeído.' };
    expect(() => buildQuestion(mc, base)).toThrow(/fato errado/);
    expect(() => buildQuestion({ type: 'true_false', prompt: 'A clorofila a possui o grupo aldeído', answer: true }, base)).toThrow(/fato errado/);
    expect(buildQuestion({ type: 'true_false', prompt: 'A clorofila a possui o grupo aldeído', answer: false, explanation: 'Quem tem é a clorofila b.' }, base).type).toBe('true_false');
  });
});

describe('o que a segunda leva ainda errou com a IA de verdade (27/12/2026, 5h42)', () => {
  it('a questão da maioria dos estudantes não entra mais', () => {
    const q = enem({
      area: 'linguagens', topic: 'Gramática – concordância verbal', options: ['precisam', 'precisariam', 'precisa', 'precisará', 'precisavam'], correct: 2, explanation: "O sujeito 'a maioria' é coletivo e exige verbo na 3ª pessoa do singular.",
      text: 'Complete a frase a seguir, observando a concordância correta: "A maioria dos estudantes ___ (precisar) de reforço nas aulas de matemática." Qual alternativa apresenta a forma verbal correta?',
    });
    expect(enemProblems(q)).toEqual(['a gramática aceita mais de uma forma']);
  });
  it('lição de 1930 a 1934: pede a revolta de 1932 e avisa que a CLT é de 1943', () => {
    const args = ['Era Vargas: da Revolução ao Estado Novo Ascensão e consolidação', 'Consolidação do poder (1930‑1934) Analisar como Vargas consolidou o poder até a Constituição de 1934'] as const;
    expect(essentialsFor(...args).join()).toContain('Revolução Constitucionalista');
    expect(factsFor(...args).join()).toContain('A CLT é de 1943');
    expect(wrongFacts('O governo criou a Aliança dos Fazendeiros para ter apoio rural.')).toHaveLength(1);
    // As causas de 1930 continuam com a lista delas.
    expect(essentialsFor('Era Vargas', 'Causas da Revolução de 1930').join()).toContain('Júlio Prestes');
  });
  it('preço em dólar não vira fórmula', () => {
    expect(tidyMath('caiu de cerca de US$0,30 para US$0,12 por libra')).toBe('caiu de cerca de US\\$0,30 para US\\$0,12 por libra');
    expect(tidyMath('custa R$ 10 e US$ 2')).toBe('custa R\\$ 10 e US\\$ 2');
    expect(tidyMath('$x + 2$ vale 5')).toBe('$x + 2$ vale 5');
  });
});
