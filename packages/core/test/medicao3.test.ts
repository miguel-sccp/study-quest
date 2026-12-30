import { describe, expect, it } from 'vitest';
import {
  alsoCorrect, asksExplanation, buildQuestion, enemProblems, factsFor, grade, hasTwoAnswers, isReliableQuestion, perMoleculeSlip, reactionsIn, reliableQuestions, sameReaction, unbalancedFormula, withSelfCheck, wrongFacts,
  type EnemQuestion, type Question,
} from '../src';

/** O que a IA de verdade errou em 27/12/2026, com os 7 graves no ar: lição "Fase clara" e um simulado de 20. */

const base = { lessonId: 'l1', unitId: 'u1', conceptIds: ['c1'], sourceRefs: [] };

describe('resposta certa recusada em pergunta de explicação', () => {
  const rotor = { type: 'short_answer', prompt: 'Como a ATP sintase gera ATP?', accepted: ['rotor'], keywords: ['rotor'], explanation: 'A ATP sintase gira a subunidade F₀, permitindo a formação de ATP a partir de ADP e Pi.' };
  it('vira questão em que o aluno compara com a resposta esperada', () => {
    const q = buildQuestion(rotor, base) as Extract<Question, { type: 'essay' }>;
    expect(q.type).toBe('essay');
    expect(q.modelAnswer).toContain('ADP e Pi');
    expect(q.rubric).toEqual(['Ideia principal: rotor']);
    const text = 'Os prótons passam por ela e essa energia junta ADP com fosfato';
    expect(grade(q, { type: 'essay', text }).needsReview).toBe(true);
    expect(grade(q, { type: 'essay', text, selfScore: 1 }).correct).toBe(true);
    expect(() => buildQuestion({ ...rotor, explanation: '' }, base)).toThrow(/pergunta aberta/);
  });
  it('separa explicação de nome, termo e número', () => {
    for (const [p, a] of [
      ['Como a ATP sintase gera ATP?', 'rotor'], ['Qual é a relação entre NADP+ e NADPH?', 'redução'], ['Por que o céu é azul?', 'dispersão'], ['Explique o efeito estufa.', 'gases'], ['Qual é o papel do fosfato inorgânico?', 'substrato'],
      ['O que acontece com a água na fotólise?', 'quebra'], ['Em 1930 houve uma crise. Por que Vargas chegou ao poder?', 'revolução'], ['Defina PA.', 'sequência em que a diferença é constante'],
    ] as const) expect(asksExplanation(p, a), p).toBe(true);
    for (const [p, a] of [
      ['Como se chama a organela da fotossíntese?', 'cloroplasto'], ['Como é chamado o aumento geral dos preços?', 'inflação'], ['Como era conhecida a política de Minas e São Paulo?', 'café com leite'], ['Qual gás é liberado?', 'oxigênio'],
      ['Qual é a razão da PA 2, 5, 8?', '3'], ['Qual é a função afim que passa por (0, 1)?', 'f(x) = x + 1'], ['Quem assumiu em 1930?', 'Getúlio Vargas'], ['Qual é a capital do Brasil?', 'Brasília'], ['Qual é o nome da função do segundo grau?', 'quadrática'],
      ['Em que ano começou o Estado Novo?', '1937'], ['Qual organela faz a respiração celular?', 'mitocôndria'],
    ] as const) expect(asksExplanation(p, a), p).toBe(false);
  });
  it('a já guardada muda na lição e sai da prova e da revisão; a do professor fica como está', () => {
    const ok = buildQuestion({ type: 'short_answer', prompt: 'Qual gás é liberado?', accepted: ['oxigênio'], explanation: 'É o O₂.' }, base) as Extract<Question, { type: 'short_answer' }>;
    const old: Question = { ...ok, id: 'old', prompt: rotor.prompt, accepted: ['rotor'], requiredKeywords: ['rotor'], explanation: rotor.explanation };
    expect(withSelfCheck([ok, old]).map((q) => [q.id === 'old', q.type])).toEqual([[false, 'short_answer'], [true, 'essay']]);
    expect(isReliableQuestion(old)).toBe(false);
    expect(reliableQuestions([ok, old])).toEqual([ok]);
    expect(withSelfCheck([{ ...old, origin: 'manual' }])[0]!.type).toBe('short_answer');
  });
});

describe('equações químicas', () => {
  const eq = '2 H₂O → 4 H⁺ + 4 e⁻ + O₂';
  it('lê os jeitos em que a IA escreve', () => {
    for (const s of [eq, '2 H_2O \\rightarrow 4 H^+ + 4 e^- + O_2', '\\ce{2H2O -> 4H+ + 4e- + O2}', '$2\\,\\text{H}_2\\text{O} \\to 4\\,\\text{H}^{+} + 4\\,\\text{e}^{-} + \\text{O}_2$'])
      expect(sameReaction(s, eq), s).toBe(true);
    const [r] = reactionsIn(`A fotólise libera elétrons, prótons e oxigênio: ${eq}. Os elétrons entram na cadeia.`);
    expect([...r!.left, ...r!.right]).toEqual([['H2O', 2], ['H^+', 4], ['e^-', 4], ['O2', 1]]);
    expect(reactionsIn('Se chove → a rua molha. A → B')).toHaveLength(1);
    expect(reactionsIn('Sem equação aqui.')).toEqual([]);
  });
  it('"por molécula" com o coeficiente da equação inteira', () => {
    const q = 'Quantos elétrons são liberados por cada molécula de água?';
    expect(perMoleculeSlip(q, 4, eq)).toBe(2);
    expect(perMoleculeSlip(q, 2, eq)).toBeNull();
    expect(perMoleculeSlip('Quantos elétrons são liberados por 2 moléculas de água?', 4, eq)).toBeNull();
    const raw = { type: 'numeric', prompt: q, answer: 4, explanation: 'Olhe a equação da fotólise.' };
    expect(() => buildQuestion(raw, { ...base, lessonText: eq })).toThrow(/por molécula são 2/);
    expect(buildQuestion({ ...raw, answer: 2 }, { ...base, lessonText: eq }).type).toBe('numeric');
  });
  it('a mesma equação dobrada também está balanceada', () => {
    const o = ['MnO4- + 5Fe^{2+} + 8H+ -> Mn^{2+} + 5Fe^{3+} + 4H2O', '2MnO4- + 5Fe^{2+} + 16H+ -> 2Mn^{2+} + 5Fe^{3+} + 8H2O', 'MnO4- + 3Fe^{2+} + 6H+ -> Mn^{2+} + 3Fe^{3+} + 3H2O', 'MnO4- + Fe^{2+} + 4H+ -> Mn^{2+} + Fe^{3+} + 2H2O', '2MnO4- + 10Fe^{2+} + 16H+ -> 2Mn^{2+} + 10Fe^{3+} + 8H2O'].map((s) => `$\\ce{${s}}$`);
    const p = 'Qual é a equação balanceada correta?';
    expect([1, 2, 3, 4].map((i) => alsoCorrect(p, o, [0], i))).toEqual([false, false, false, true]);
    expect(hasTwoAnswers('Qual é a equação balanceada com os menores coeficientes inteiros?', o, [0])).toBe(false);
  });
  it('acusa átomo que sobra, e só quando dá para ter certeza', () => {
    for (const s of ['H_2 + O_2 \\rightarrow H_2O', '\\ce{CH4 + O2 -> CO2 + 2H2O}', '\\ce{Ca(OH)2 + HCl -> CaCl2 + 2H2O}']) expect(unbalancedFormula(s), s).toBe(true);
    for (const s of [eq, '6CO_2 + 6H_2O \\rightarrow C_6H_{12}O_6 + 6O_2', '\\ce{Ca(OH)2 + 2HCl -> CaCl2 + 2H2O}', 'ADP + P_i \\rightarrow ATP', '\\ce{MnO4- + 5Fe^{2+} + 8H+ -> Mn^{2+} + 5Fe^{3+} + 4H2O}', '\\ce{HA -> H+ + A-}', 'v = \\frac{\\Delta s}{\\Delta t}', '\\ce{Fe -> Fe^{2+} + 2e-}'])
      expect(unbalancedFormula(s), s).toBe(false);
  });
});

describe('fatos trocados na lição e no simulado', () => {
  it('os cinco de hoje', () => {
    for (const s of [
      'Os elétrons liberados no PSII são passados por plastocianina, Fe-S e FNR até o Fotossistema I (PSI).',
      'No PSI: NADP⁺ + 2 e⁻ + 2 H⁺ → NADPH.', 'NADP^+ + 2 e^- + 2 H^+ \\rightarrow NADPH',
      'NADPH fornece elétrons para reduzir CO₂ na rubisco.',
      'Esse fóton tem energia de 1,82 eV, suficiente para romper a ligação na fotólise da água.',
      'A expansão do café no Sudeste ofereceu maior rentabilidade e deslocou investimentos e mão de obra da cana, sendo o principal motivo da queda da produção açucareira.',
    ]) expect(wrongFacts(s), s).toHaveLength(1);
  });
  it('o certo passa', () => {
    for (const s of [
      'Os elétrons passam por plastoquinona, citocromo b6f e plastocianina até o fotossistema I.', 'Depois do PSI, a ferredoxina entrega os elétrons à FNR, que forma NADPH.',
      'NADP⁺ + 2 e⁻ + H⁺ → NADPH', 'NADP⁺ + 2 e⁻ + 2 H⁺ → NADPH + H⁺', 'A rubisco fixa o CO₂ no ciclo de Calvin.', 'O NADPH reduz o 3-PGA.', 'Um fóton só não é suficiente para quebrar a água.',
      'O açúcar entrou em crise com a concorrência das Antilhas.', 'O café não foi a causa da queda do açúcar colonial.', 'A queda do preço do café em 1929 provocou a crise.',
    ]) expect(wrongFacts(s), s).toEqual([]);
  });
  it('a questão do simulado sai, e o pedido já leva os fatos', () => {
    const q: EnemQuestion = { area: 'humanas', topic: 'Economia colonial', text: 'Qual fator foi o mais decisivo para o declínio da produção de açúcar no Brasil colonial?', options: ['Abolição', 'Concorrência das Antilhas', 'Expansão do cultivo de café no Sudeste', 'Ouro', 'Tarifas'], correct: 2, explanation: 'A expansão do café no Sudeste deslocou mão de obra da cana, sendo o principal motivo da queda da produção açucareira.' };
    expect(enemProblems(q).join()).toContain('Antilhas');
    expect(factsFor('Trilha Avançada de Fotossíntese', 'Fase clara').join()).toContain('cada molécula de água libera 2 elétrons');
  });
});
