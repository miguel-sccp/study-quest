import { describe, expect, it } from 'vitest';
import {
  addDaysKey, buildEnemQuestionsRequest, buildStudyPlan, extractJson, factsFor, sameValueOptions, studiedDays, supportedByPage, tidyMath, withoutVerdict, wrongFacts,
  blankPrompt, buildEnemCheckRequest, buildLessonRequest, buildQuestion, buildTutorRequest, computeLessonStatuses, enemProblems, essentialsFor,
  fitMinutes, isReliableQuestion, looksLikeNonsense, missingTopics, moneyBeforeReal, parseEnemCheck, parseTopicOutline, placementResult,
  reliableQuestions, SHORT_TRACK_MINUTES, topicOutlineToTrackTree, unverifiableSource, wrongInflationLoss, wrongSums,
  type EnemQuestion, type Lesson, type LessonProgress, type PlacementQuestion, type Question, type TopicInput, type Unit,
} from '../src';

/** Casos tirados do teste completo de 27/12/2026 (43 defeitos). O número é o da lista. */

const base = { lessonId: 'l1', unitId: 'u1', conceptIds: ['c1'], sourceRefs: [] };
const enem = (over: Partial<EnemQuestion>): EnemQuestion => ({ area: 'natureza', topic: 'x', text: 'Enunciado longo o bastante para valer.', options: ['1', '2', '3', '4', '5'], correct: 0, explanation: '', ...over });

describe('1. simulado da IA com gabarito errado', () => {
  it('acha a conta que não fecha (plano inclinado: 6,41/2 ≈ 1,96)', () => {
    expect(wrongSums('Logo a = 6,41/2 ≈ 1,96 m/s².')).toHaveLength(1);
    expect(wrongSums('Logo $a = \\frac{6,41}{2} \\approx 1{,}96$ m/s².')).toHaveLength(1);
    expect(wrongSums('$2 \\cdot 3 = 7$')).toHaveLength(1);
    expect(wrongSums('12 + 5 = 16')).toHaveLength(1);
  });
  it('não acusa conta certa, arredondada, com unidade, potência, data ou milhar', () => {
    for (const s of [
      'a = 6,41/2 ≈ 3,2 m/s²', '10/3 = 3,33', '10/3 ≈ 3,3', '2/3 ≈ 0,67', '2 + 3 · 4 = 14', '50 × 0,8 = 40', '$\\frac{3}{8} = 0,375$', '1889 - 1930 = 41 anos',
      '2 · 10³ = 2000', '3 x 10^2 = 300', '1.500 + 500 = 2.000', 'x² - 4 = 0', '2x + 3 = 7', '100 - 20% = 80', '4 = 2 + 2', '3 · 4 = 2 · 6', 'pH = 4,74 + log(0,83) = 4,66', '9 - 4 - 5 = 0', '-3 + 5 = 2', 'de 10 - 12 = nada',
    ]) expect(wrongSums(s), s).toEqual([]);
  });
  it('recusa explicação que aponta outra alternativa', () => {
    expect(enemProblems(enem({ correct: 2, explanation: 'Por isso a alternativa correta é a B.' }))).toHaveLength(1);
    expect(enemProblems(enem({ correct: 1, explanation: 'Por isso a alternativa correta é a B.' }))).toEqual([]);
    // A conta dá 4,66, que é outra opção, e o gabarito diz 4,74.
    expect(enemProblems(enem({ options: ['4,74', '4,66', '5', '9', '7'], correct: 0, explanation: 'Fazendo a conta, o pH fica 4,66' }))).toHaveLength(1);
    expect(enemProblems(enem({ options: ['4,74', '4,66', '5', '9', '7'], correct: 1, explanation: 'Fazendo a conta, o pH fica 4,66' }))).toEqual([]);
  });
  it('recusa citação que a IA não consultou', () => {
    for (const s of ['Leia o poema de Oswald de Andrade a seguir.', 'Segundo dados do IBGE de 2025, 30% da população', 'Texto (ANDRADE, Oswald de. Poesias, 1925)', 'Disponível em: site. Acesso em 2025']) expect(unverifiableSource(s), s).not.toBeNull();
    for (const s of ['Uma loja vende um conto por R$ 10.', 'A ONU foi criada em 1945.', 'Marina leu um trecho do manual da geladeira.', 'A Declaração dos Direitos do Homem e do Cidadão (1789) afirma que']) expect(unverifiableSource(s), s).toBeNull();
  });

  it('a segunda conferência não vê o gabarito e descarta o que não bate', () => {
    const qs = [enem({ correct: 0, explanation: 'segredo' }), enem({ correct: 1, explanation: 'segredo' }), enem({ correct: 2 }), enem({ correct: 3 }), enem({ correct: 4 })];
    let seed = 0.2;
    const { request, orders } = buildEnemCheckRequest(qs, () => (seed = (seed * 9301 + 0.49297) % 1));
    expect(request.messages[0]!.content).not.toContain('segredo');
    expect(request.maxTokens).toBeLessThanOrEqual(8000);
    const letter = (n: number, option: number) => 'ABCDE'[orders[n]!.indexOf(option)]!;
    const ok = parseEnemCheck({ answers: [
      { n: 1, answer: letter(0, 0), problem: null }, // bate
      { n: 2, answer: letter(1, 3) }, // deu outra
      { n: 3, answer: 'X', problem: 'nenhuma serve' },
      { n: 4, answer: letter(3, 3), problem: 'cita um poema que não reconheço' },
      // a 5 não veio
    ] }, qs, orders);
    expect(ok).toEqual([qs[0]]);
    expect(() => parseEnemCheck({}, qs, orders)).toThrow();
    // Duas respostas diferentes para a mesma questão: fora.
    expect(parseEnemCheck({ answers: [{ n: 1, answer: letter(0, 0) }, { n: 1, answer: letter(0, 1) }] }, qs, orders)).toEqual([]);
  });

  it('questão de lição com conta errada na explicação também não entra', () => {
    expect(() => buildQuestion({ type: 'numeric', prompt: 'Quanto vale a?', answer: 1.96, explanation: 'a = 6,41/2 ≈ 1,96' }, base)).toThrow(/conta errada/);
    expect(buildQuestion({ type: 'numeric', prompt: 'Quanto vale a?', answer: 3.2, tolerance: 0.01, explanation: 'a = 6,41/2 ≈ 3,2' }, base).type).toBe('numeric');
    // Em "ache o erro" a conta errada é o assunto.
    expect(buildQuestion({ type: 'find_error', prompt: 'Ache o erro', steps: ['2x = 6', 'x = 4'], wrongStep: 1, correction: 'x = 3', explanation: 'O aluno fez 6 - 2 = 3' }, base).type).toBe('find_error');
  });
});

describe('3. questão de ordenar sem ordem certa', () => {
  const crisis = { type: 'ordering', prompt: 'Ordene corretamente os fatores que levaram à crise política', items: ['Dívida externa', 'Inflação', 'Crise fiscal', 'Polarização'] };
  it('recusa causas, passos sem prova e chaves fora de ordem', () => {
    expect(() => buildQuestion(crisis, base)).toThrow();
    expect(() => buildQuestion({ ...crisis, orderBy: 'time', keys: [1, 2, 3, 4] }, base)).toThrow(/não têm ordem/);
    expect(() => buildQuestion({ type: 'ordering', prompt: 'Ordene as etapas', items: ['observar o maior expoente', 'verificar se a é diferente de zero', 'concluir'] }, base)).toThrow();
    expect(() => buildQuestion({ type: 'ordering', prompt: 'Ordene os fatos', orderBy: 'time', items: ['a1', 'b1', 'c1'], keys: [1961, 1964, 1964] }, base)).toThrow(/ordem única/);
  });
  it('aceita fatos com anos diferentes', () => {
    const q = buildQuestion({ type: 'ordering', prompt: 'Do mais antigo ao mais novo:', orderBy: 'time', items: ['Renúncia de Jânio', 'Golpe', 'AI-5'], keys: [1961, 1964, '1968'] }, base);
    expect(q.type === 'ordering' && q.orderBy).toBe('time');
  });
  it('as antigas saem do treino, sem deixar a lista vazia', () => {
    const old = { ...buildQuestion({ type: 'ordering', prompt: 'Do mais antigo ao mais novo:', orderBy: 'time', items: ['a1', 'b1', 'c1'], keys: [1, 2, 3] }, base), orderBy: undefined } as Question;
    const tf = buildQuestion({ type: 'true_false', prompt: 'É verdade?', answer: true }, base);
    expect(isReliableQuestion(old)).toBe(false);
    expect(isReliableQuestion({ ...old, origin: 'manual' })).toBe(true);
    expect(reliableQuestions([old, tf])).toEqual([tf]);
    expect(reliableQuestions([old])).toEqual([old]);
  });
});

describe('4. lição de História fraca', () => {
  it('sabe o que não pode faltar nas causas do golpe de 1964', () => {
    const must = essentialsFor('A ditadura militar no Brasil', 'Causas da crise até 1964');
    expect(must.length).toBeGreaterThan(3);
    const weak = 'A inflação subiu, a dívida externa cresceu e houve polarização política.';
    expect(missingTopics(weak, must)).toEqual(expect.arrayContaining(['João Goulart', 'reformas de base', 'Guerra Fria']));
    const good = 'Com a renúncia de Jânio Quadros em 1961, João Goulart só assumiu depois de aceitar o parlamentarismo. As reformas de base dividiram o país em plena Guerra Fria.';
    expect(missingTopics(good, must)).toEqual([]);
    expect(essentialsFor('Equações do 2º grau', 'Causas do erro')).toEqual([]);
  });
  it('dos itens planejados pela IA, aceita faltar um pouco', () => {
    expect(missingTopics('Fala de capitanias hereditárias e do governo-geral.', [], ['Capitanias hereditárias', 'Governo-Geral', 'Tratado de Tordesilhas'])).toEqual([]);
    expect(missingTopics('Não fala de nada.', [], ['Capitanias hereditárias', 'Governo-Geral', 'Tratado de Tordesilhas'])).toHaveLength(3);
  });
  it('acusa real em 1959 e perda de poder de compra errada', () => {
    expect(moneyBeforeReal('Em 1959, um produto de R$ 100,00 passou a custar R$ 148,00.')).toHaveLength(1);
    expect(moneyBeforeReal('Em 1959, o salário valeria hoje R$ 1.500,00.')).toEqual([]);
    expect(moneyBeforeReal('Em 1999, custava R$ 10.')).toEqual([]);
    expect(wrongInflationLoss('Com inflação de 48%, o salário perdeu quase metade do poder de compra.')).toHaveLength(1);
    expect(wrongInflationLoss('Com inflação de 48%, o salário perdeu cerca de 32% do poder de compra.')).toEqual([]);
    expect(wrongInflationLoss('A inflação de 10% ao ano assustou.')).toEqual([]);
  });
  it('o planejado no sumário chega ao pedido da lição', () => {
    const input: TopicInput = { subject: 'História', topic: 'Ditadura militar', level: 'advanced', size: 'short' };
    const outline = parseTopicOutline({ title: 'Ditadura militar', units: [{ title: 'O golpe', lessons: [{ title: 'Causas até 1964', goal: 'Explicar a crise.', minutes: 15, must: ['Comício da Central', 'x'] }] }] }, input);
    expect(outline.units[0]!.lessons[0]!.must).toEqual(['Comício da Central']);
    const tree = topicOutlineToTrackTree(outline, { subjectId: 's', input });
    expect(tree.lessons[0]!.sections[1]!.body).toBe('Comício da Central');
    const req = buildLessonRequest({ trackId: 't', trackTitle: 'Ditadura militar', unitTitle: 'O golpe', lesson: tree.lessons[0]!, sourceText: '', materialId: null, pages: [], existingConcepts: [], topic: { subject: 'História', goal: 'Explicar a crise.', must: ['Comício da Central'] } });
    expect(req.messages[0]!.content).toMatch(/NÃO PODE FALTAR.*João Goulart.*Comício da Central/);
  });
});

describe('5. tutor que não responde à pergunta', () => {
  const q = buildQuestion({ type: 'numeric', prompt: 'Resolva x² - 4 = 0 (raiz positiva).', answer: 2 }, base);
  const long = 'explicação anterior '.repeat(100);
  it('a pergunta nova vai inteira e por último, mesmo depois de uma explicação longa', () => {
    const r = buildTutorRequest({ q, given: '4', feedback: [], history: [{ a: long }], followUp: 'Resolve com Bhaskara?' });
    expect(r.messages.at(-1)).toEqual({ role: 'user', content: 'Minha pergunta agora: Resolve com Bhaskara?' });
    expect(r.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(r.system).toMatch(/Responda à ÚLTIMA pergunta/);
    expect(r.system).toMatch(/Não repita a explicação/);
  });
  it('a segunda pergunta leva a conversa em ordem', () => {
    const r = buildTutorRequest({ q, given: '4', feedback: [], history: [{ a: 'A' }, { q: 'por quê?', a: 'B' }], followUp: 'e se fosse 9?' });
    expect(r.messages.map((m) => m.content.slice(-30))).toEqual([expect.stringContaining('Explique o meu erro.'), 'A', 'por quê?', 'B', expect.stringContaining('e se fosse 9?')]);
  });
  it('sem material, não cita página (31)', () => {
    expect(buildTutorRequest({ q, given: '4', feedback: [] }).system).toContain('Não há material');
    expect(buildTutorRequest({ q, given: '4', feedback: [], sourceExcerpt: 'texto' }).system).toContain('Baseie-se no trecho');
  });
});

describe('9. desafio trancado depois de ir bem', () => {
  const unit: Unit = { id: 'u', trackId: 't', ord: 1, title: 'u', summary: '', difficulty: 3, importance: 3, estMinutes: 30, prerequisiteIds: [], sourceRefs: [] };
  const lesson = (id: string, kind: Lesson['kind']): Lesson => ({ id, unitId: 'u', ord: kind === 'boss' ? 2 : 1, kind, title: id, sections: [], conceptIds: ['c1', 'c2'], estMinutes: 10, status: 'ready', origin: 'ai' });
  const units = [{ unit, lessons: [lesson('a', 'lesson'), lesson('boss', 'boss')] }];
  const at = (score: number) => computeLessonStatuses(units, new Map<string, LessonProgress>([['a', { lessonId: 'a', status: 'completed', bestScore: score, attempts: 1, completedAt: 'x' }]]), new Map()).get('boss');
  it('abre com 94%, mesmo sem treinar todos os conceitos', () => {
    expect(at(0.94)).toBe('available');
    expect(at(0.8)).toBe('available');
    expect(at(0.72)).toBe('locked');
  });
});

describe('10. tema sem sentido', () => {
  it('barra teclas batidas e figurinhas, deixa passar sigla e tema raro', () => {
    for (const s of ['🦄🦄 asdfgh qwerty zzz', '🦄🦄', 'asdf', 'kkkkk', 'hjkl zxcvb', '???']) expect(looksLikeNonsense(s), s).toBe(true);
    for (const s of ['DNA', 'HTML e CSS', 'PG', 'Equações do 2º grau', 'xadrez', 'SQL', 'equasao', 'MPB', '1964', 'Kpop', 'física', 'rhythm', 'Übungen']) expect(looksLikeNonsense(s), s).toBe(false);
  });
  it('aceita o "não é tema" da IA em vez de inventar uma trilha', () => {
    const o = parseTopicOutline({ valid: false, reason: 'letras aleatórias' }, { subject: 'História', topic: 'asdf', level: 'beginner', size: 'short' });
    expect(o).toEqual({ title: '', units: [], invalid: 'letras aleatórias' });
  });
});

describe('14. {{0}} aparecendo no enunciado', () => {
  it('tira a frase repetida e as marcas', () => {
    expect(blankPrompt('Complete: O coeficiente c vale {{0}}.', 'O coeficiente c vale {{0}}.')).toBe('Complete:');
    expect(blankPrompt('O coeficiente c vale {{0}}.', 'O coeficiente c vale {{0}}.')).toBe('');
    expect(blankPrompt('O coeficiente independente vale ___.', 'O coeficiente independente vale {{0}}.')).toBe('');
    expect(blankPrompt('Complete com o nome da organela.', 'A {{0}} produz ATP.')).toBe('Complete com o nome da organela.');
    const q = buildQuestion({ type: 'fill_blank', prompt: 'A {{0}} produz ATP.', template: 'A {{0}} produz ATP.', blanks: [['mitocôndria']] }, base);
    expect(q.prompt).toBe('Complete:');
  });
});

describe('20. trilha "Rápida, até 1 hora"', () => {
  const input: TopicInput = { subject: 'Matemática', topic: 'x', level: 'beginner', size: 'short' };
  const lessons = (n: number, m: number) => Array.from({ length: n }, (_, i) => ({ title: `L${i}`, goal: 'g', minutes: m }));
  it('cabe em 1 hora na tela da trilha, mesmo se a IA exagerar', () => {
    for (const raw of [{ units: [{ title: 'A', lessons: lessons(4, 20) }, { title: 'B', lessons: lessons(4, 20) }, { title: 'C', lessons: lessons(4, 20) }] }, { units: [{ title: 'A', lessons: lessons(3, 25) }] }, { units: [{ title: 'A', lessons: lessons(2, 10) }] }]) {
      const o = parseTopicOutline(raw, input);
      const sum = o.units.flatMap((u) => u.lessons).reduce((n, l) => n + l.estMinutes, 0);
      expect(sum).toBeLessThanOrEqual(SHORT_TRACK_MINUTES);
      const tree = topicOutlineToTrackTree(o, { subjectId: 's', input });
      expect(tree.units.reduce((n, u) => n + u.estMinutes, 0)).toBeLessThanOrEqual(60);
      expect(o.units.every((u) => u.lessons.length > 0 && u.lessons.every((l) => l.estMinutes >= 8))).toBe(true);
    }
  });
  it('trilha que já cabe não muda', () => {
    const u = [{ title: 'A', summary: '', difficulty: 2 as const, lessons: [{ title: 'L', goal: '', estMinutes: 15 }] }];
    expect(fitMinutes(u, 48)).toEqual(u);
  });
});

describe('23. teste de nível', () => {
  const qs: PlacementQuestion[] = [1, 2, 3, 4, 5].map((difficulty) => ({ prompt: `q${difficulty}`, options: ['a', 'b'], correctIndex: 0, difficulty }));
  it('acertar 3 fáceis e dizer "não sei" nas outras não é avançado', () => {
    const easy = qs.map((q) => ({ ...q, difficulty: Math.min(2, q.difficulty) }));
    expect(placementResult(easy, [0, 0, 0, null, null])).toBe('beginner');
    expect(placementResult(qs, [0, 0, null, null, null])).toBe('beginner');
    expect(placementResult(qs, [0, 0, 0, null, null])).toBe('advanced');
    expect(placementResult(qs, [0, 0, 0, 1, 0])).toBe('expert');
    expect(placementResult(easy, [0, 0, 0, 0, 0])).toBe('beginner');
    expect(placementResult(qs, [1, 1, 1, 1, 1])).toBe('beginner');
  });
});

describe('37 e 41. contas de dias e semanas', () => {
  it('dia de estudo é o que tem pelo menos 1 minuto', () => {
    expect([...studiedDays([['2026-12-01', 0.4], ['2026-12-02', 1], ['2026-12-03', 25]])]).toEqual(['2026-12-02', '2026-12-03']);
  });
  it.each(['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-30'])('plano de 2 semanas começando em %s tem 2 semanas', (startDate) => {
    const plan = buildStudyPlan(
      Array.from({ length: 6 }, (_, i) => ({ id: `u${i}`, title: `U${i}`, ord: i + 1, difficulty: 2 as const, importance: 3 as const, prerequisiteIds: [], mastery: 0, lessons: [{ id: `l${i}`, kind: 'lesson' as const, title: 'L', estMinutes: 15 }, { id: `b${i}`, kind: 'boss' as const, title: 'B', estMinutes: 10 }] })),
      { startDate, endDate: addDaysKey(startDate, 13), minutesPerDay: 60, weekdays: [0, 1, 2, 3, 4, 5, 6], sessionStyle: 'short', currentLevel: 'basic', target: 'proficient' },
    );
    expect(plan.weeks.map((w) => w.weekStart)).toEqual([startDate, addDaysKey(startDate, 7)]);
    expect(plan.weeks.reduce((n, w) => n + w.plannedMinutes, 0)).toBe(plan.days.reduce((n, d) => n + d.plannedMinutes, 0));
    expect(plan.weeks.flatMap((w) => w.unitsFinished)).toHaveLength(6);
  });
});

describe('40. "Fonte: material, p. N" só com o que está na página', () => {
  const source = '[p. 1]\nA fotossíntese acontece nos cloroplastos, onde a clorofila absorve luz e a planta produz glicose e oxigênio.\n[p. 2]\nA respiração celular ocorre nas mitocôndrias.';
  it('paráfrase do texto passa; frase de outro assunto não', () => {
    expect(supportedByPage('Nos cloroplastos, a clorofila da planta absorve a luz para produzir glicose.', source, 1)).toBe(true);
    expect(supportedByPage('O cientista Jan Ingenhousz descobriu em experiências holandesas que bolhas apareciam durante tardes ensolaradas.', source, 1)).toBe(false);
    expect(supportedByPage('Nos cloroplastos, a clorofila da planta absorve a luz para produzir glicose.', source, 2)).toBe(false);
  });
  it('sem página marcada ou texto curto demais, não acusa', () => {
    expect(supportedByPage('Qualquer explicação comprida sobre outro assunto completamente diferente daqui', source, 9)).toBe(true);
    expect(supportedByPage('Resumo rápido', source, 1)).toBe(true);
  });
});

describe('segunda leva: o que o teste com a IA de verdade achou', () => {
  it('duas alternativas com o mesmo valor (25π e 78,5)', () => {
    expect(sameValueOptions(['25π', '50π', '25', '78,5', '125π'])).toEqual([0, 3]);
    expect(sameValueOptions(['$25\\pi$ cm²', '$50\\pi$ cm²', '78,5 cm²', '10 cm²', '5 cm²'])).toEqual([0, 2]);
    expect(sameValueOptions(['1/2', '0,5', '2', '3', '4'])).toEqual([0, 1]);
    expect(enemProblems(enem({ options: ['25π', '50π', '25', '78,5', '125π'], correct: 0, explanation: 'A área é 25π.' }))).toHaveLength(1);
  });
  it('não acusa alternativas diferentes', () => {
    for (const o of [['70', '78', '80', '90', '100'], ['3,14', '3,15', '3', '4', '5'], ['50%', '25%', '75%', '33%', '0%'], ['5 m', '5 km', '6 m', '7 m', '8 m'], ['a = 4 m/s² e s = 50 m', 'a = 4 m/s² e s = 40 m', 'x', 'y', 'z'], ['1.500', '1,5', '15', '150', '2'], ['1/3', '1/4', '0,3', '0,2', '1'], ['Liberdade', 'Igualdade', 'Fraternidade', 'Propriedade', 'Religião'], ['500 kcal/m²/ano', '50 kcal/m²/ano', '5.000 kcal/m²/ano', '250 kcal/m²/ano', '0 kcal/m²/ano']]) expect(sameValueOptions(o), o.join()).toBeNull();
  });
  it('a conferência descarta a questão em que mais de uma alternativa serve', () => {
    const qs = [enem({ correct: 0 }), enem({ correct: 0 })];
    const { request, orders } = buildEnemCheckRequest(qs, () => 0.4);
    expect(request.messages[0]!.content).toContain('"fits"');
    const L = (n: number, o: number) => 'ABCDE'[orders[n]!.indexOf(o)]!;
    expect(parseEnemCheck({ answers: [{ n: 1, fits: [L(0, 0), L(0, 3)], answer: L(0, 0) }, { n: 2, fits: [L(1, 0)], answer: L(1, 0), problem: null }] }, qs, orders)).toEqual([qs[1]]);
  });
  it('quem criou e quem confere contam os níveis da cadeia alimentar', () => {
    expect(buildEnemQuestionsRequest('natureza', 5, 'x').system).toContain('consumidor secundário (2ª transferência)');
    expect(buildEnemCheckRequest([enem({})]).request.system).toContain('consumidor secundário (2ª transferência)');
  });
  it('Aliança Liberal: Minas, Rio Grande do Sul e Paraíba, não Pernambuco', () => {
    expect(wrongFacts('Em 1930, Minas Gerais e Pernambuco formaram a Aliança Liberal, apoiando Getúlio Vargas.')).toHaveLength(1);
    expect(wrongFacts('A Aliança Liberal foi formada por Minas Gerais, Pernambuco e Paraíba.')).toHaveLength(1);
    for (const s of ['A Aliança Liberal foi formada por Minas Gerais, Rio Grande do Sul e Paraíba contra o candidato de São Paulo.', 'A Aliança Liberal enfrentou Júlio Prestes, candidato de São Paulo.', 'Minas Gerais rompeu com São Paulo e entrou na Aliança Liberal.']) expect(wrongFacts(s), s).toEqual([]);
    const facts = factsFor('Era Vargas: da Revolução ao Estado Novo', 'Causas da Revolução de 1930');
    expect(facts.join()).toContain('Rio Grande do Sul e Paraíba');
    expect(wrongFacts(facts.join())).toEqual([]);
    expect(factsFor('Equações', 'Causas do erro')).toEqual([]);
  });
  it('nomes com espaço estreito não saem grudados; número e unidade continuam juntos', () => {
    expect(tidyMath('São\u202fPaulo e **Rio\u202fGrande\u202fdo\u202fSul**')).toBe('São Paulo e **Rio Grande do Sul**');
    expect(extractJson('{"a":"Minas\u202fGerais, 12\u202fkg"}')).toEqual({ a: 'Minas Gerais, 12\u202fkg' });
  });
  it('o tutor fala da opção pelo texto, porque a ordem na tela é outra', () => {
    const q = buildQuestion({ type: 'multiple_choice', prompt: 'Qual estado não fazia parte?', options: ['São Paulo', 'Minas Gerais', 'Rio Grande do Sul'], correct: [2] }, base);
    const r = buildTutorRequest({ q, given: 'São Paulo', feedback: [] });
    expect(r.messages[0]!.content).not.toMatch(/^[A-E]\) /m);
    expect(r.messages[0]!.content).toContain('- Rio Grande do Sul');
    expect(r.system).toContain('nunca por letra');
  });
  it('"Correto:" não aparece embaixo da opção errada', () => {
    expect(withoutVerdict('Correto: São Paulo fazia parte do acordo.')).toBe('São Paulo fazia parte do acordo.');
    expect(withoutVerdict('Incorreta. o valor é outro')).toBe('O valor é outro');
    for (const s of ['Certamente não é isso', 'Corretor é quem vende', 'Correto']) expect(withoutVerdict(s)).toBe(s);
  });
});
