import { describe, expect, it } from 'vitest';
import { FIGURE_PHRASES, buildLessonRequest, buildQuestion, buildTutorRequest, describeFigure, parseFigure, parseGeneratedLesson, type LessonGenContext } from '../src';
import { memoryRepo, sampleTree } from './helpers';

type Raw = Record<string, unknown>;
const base = { lessonId: 'l1', unitId: 'u1', conceptIds: ['c1'], sourceRefs: [] };
const mc = (prompt: string, options: string[], correct: number, figure: Raw, explanation = ''): Raw => ({ type: 'multiple_choice', prompt, options, correct: [correct], explanation, figure });
const num = (prompt: string, answer: number, figure: Raw, more: Raw = {}): Raw => ({ type: 'numeric', prompt, answer, explanation: '', figure, ...more });
const short = (prompt: string, accepted: string[], figure: Raw): Raw => ({ type: 'short_answer', prompt, accepted, explanation: '', figure });

const books = { kind: 'chart', style: 'bars', title: 'Livros emprestados', unit: 'livros', data: [['Março', 12], ['Abril', 20], ['Maio', 15], ['Junho', 9]] };
const parabola = { kind: 'graph', a: 1, b: -2, c: -3 };
const line = { kind: 'graph', a: 0, b: 2, c: 1 };
const tri = { kind: 'right_triangle', legs: [6, 8], hyp: null, unit: 'cm' };
const food = { kind: 'chain', items: ['Capim', 'Gafanhoto', 'Sapo', 'Cobra'], hide: 2 };
const vargas = { kind: 'timeline', events: [[1930, 'Revolução de 1930'], [1937, 'Estado Novo'], [1945, 'Fim do Estado Novo']], hide: 1 };
const series = { kind: 'circuit', mode: 'series', volts: 12, ohms: [4, 2] };

const BOAS: Raw[] = [
  num('No gráfico, quantos livros foram emprestados em abril?', 20, books),
  num('Pelo gráfico, qual foi a média de livros emprestados por mês?', 14, books),
  num('No gráfico, qual a diferença entre os empréstimos de abril e de junho?', 11, books),
  num('Quantos livros foram emprestados ao todo nos quatro meses do gráfico?', 56, books),
  mc('Em que mês do gráfico houve mais empréstimos?', ['Março', 'Abril', 'Maio', 'Junho'], 1, books),
  mc('Which month in the chart had the lowest number of loans?', ['Março', 'Abril', 'Maio', 'Junho'], 3, books),
  mc('Quais são as raízes da função do gráfico?', ['−1 e 3', '1 e −3', '0 e 2', '−3 e 0'], 0, parabola),
  mc('Qual é o vértice da parábola do gráfico?', ['(1, −4)', '(−1, 4)', '(0, −3)', '(3, 0)'], 0, parabola),
  num('Observe o gráfico de f. Qual é o valor de $f(2)$?', -3, parabola),
  mc('Qual é a função representada no gráfico?', ['$f(x) = 2x + 1$', '$f(x) = x + 2$', '$f(x) = -2x + 1$'], 0, line),
  num('Qual é o valor mínimo da função do gráfico?', -4, parabola),
  num('Qual é a hipotenusa do triângulo da figura, com duas casas decimais?', 5.83, { kind: 'right_triangle', legs: [5, 3], hyp: null, unit: 'cm' }),
  num('Qual é o coeficiente angular da reta do gráfico?', 2, line),
  num('Qual é a medida da hipotenusa do triângulo da figura?', 10, tri, { unit: 'cm' }),
  num('Na figura, a hipotenusa mede 13 m. Quanto mede o outro cateto?', 12, { kind: 'right_triangle', legs: [5, null], hyp: 13, unit: 'm' }),
  num('Qual é a medida do ângulo que falta no triângulo da figura?', 70, { kind: 'angles', values: [50, 60, null] }),
  num('Qual é a área do terreno da figura?', 40, { kind: 'rectangle', width: 8, height: 5, unit: 'm' }),
  num('Qual é o perímetro do retângulo da figura?', 26, { kind: 'rectangle', width: 8, height: 5, unit: 'm' }),
  mc('Qual é a área do círculo da figura?', ['$25\\pi$ cm²', '$10\\pi$ cm²', '$5\\pi$ cm²'], 0, { kind: 'circle', radius: 5, unit: 'cm' }),
  num('Qual é o comprimento da circunferência da figura? Use $\\pi = 3{,}14$.', 31.4, { kind: 'circle', radius: 5, unit: 'cm' }),
  mc('Que fração da figura está pintada?', ['$\\frac{3}{8}$', '$\\frac{5}{8}$', '$\\frac{3}{5}$'], 0, { kind: 'fraction', total: 8, filled: 3 }),
  mc('Que fração da figura não está pintada?', ['3/8', '5/8', '3/5'], 1, { kind: 'fraction', total: 8, filled: 3 }),
  mc('Que letra marca o número −3 na reta da figura?', ['A', 'B', 'C'], 0, { kind: 'number_line', from: -5, to: 5, points: [['A', -3], ['B', 2], ['C', 4]] }),
  num('Na reta da figura, qual a distância entre os pontos A e B?', 5, { kind: 'number_line', from: -5, to: 5, points: [['A', -3], ['B', 2]] }),
  num('Qual é a resistência equivalente do circuito da figura?', 6, series, { unit: 'Ω' }),
  num('Qual é a corrente no circuito da figura?', 2, series, { unit: 'A' }),
  num('Qual é a força resultante sobre o bloco da figura?', 12, { kind: 'forces', right: 20, left: 8, mass: 4 }, { unit: 'N' }),
  num('Qual é a aceleração do bloco da figura?', 3, { kind: 'forces', right: 20, left: 8, mass: 4 }, { unit: 'm/s²' }),
  num('Quantos elétrons de valência tem o átomo da figura?', 1, { kind: 'atom', symbol: 'Na' }),
  mc('Conte os elétrons. De qual elemento é o átomo da figura?', ['Sódio', 'Magnésio', 'Neônio'], 0, { kind: 'atom', symbol: 'Na', hideName: true }),
  mc('Que ser vivo completa a cadeia do esquema?', ['O sapo', 'O gavião', 'O fungo'], 0, food),
  mc('No esquema, quem é o consumidor secundário?', ['Gafanhoto', 'Sapo', 'Cobra'], 1, { ...food, hide: null }),
  short('Que fato falta na linha do tempo?', ['Estado Novo'], vargas),
  num('Em que ano começou o Estado Novo, que falta na linha do tempo?', 1937, { ...vargas, hideYear: true }),
];

/** A resposta não sai da imagem (ou a imagem não fecha): a questão inteira é descartada. */
const RUINS: [string, Raw][] = [
  ['valor de outro mês', num('No gráfico, quantos livros foram emprestados em abril?', 15, books)],
  ['mês que não é o maior', mc('Em que mês do gráfico houve mais empréstimos?', ['Março', 'Abril', 'Maio'], 2, books)],
  ['empate no maior', mc('Em que mês do gráfico houve mais empréstimos?', ['Março', 'Abril', 'Maio'], 1, { ...books, data: [['Março', 20], ['Abril', 20], ['Maio', 15]] })],
  ['média errada', num('Pelo gráfico, qual foi a média de livros por mês?', 15, books)],
  ['pergunta que o app não sabe conferir', mc('O que explica a queda em junho no gráfico?', ['Férias', 'Chuva', 'Greve'], 0, books)],
  ['raízes com sinal trocado', mc('Quais são as raízes da função do gráfico?', ['1 e −3', '−1 e 3'], 0, parabola)],
  ['raiz que não dá para ler na malha', num('Qual é a raiz da função do gráfico?', 0.333, { kind: 'graph', a: 0, b: 3, c: -1 }, { tolerance: 0.01 })],
  ['ponto fora do desenho', num('No gráfico, quanto vale $f(9)$?', 60, parabola)],
  ['máximo numa parábola que só tem mínimo', num('Qual é o valor máximo da função do gráfico?', -4, parabola)],
  ['função que não é a do gráfico', mc('Qual é a função representada no gráfico?', ['$f(x) = x + 2$', '$f(x) = 2x + 1$'], 0, line)],
  ['hipotenusa errada', num('Qual é a hipotenusa do triângulo da figura?', 14, tri)],
  ['medida diferente no enunciado', num('Os catetos da figura medem 6 cm e 9 cm. Quanto mede a hipotenusa?', 10, tri)],
  ['a resposta já está escrita na imagem', num('Qual é a hipotenusa do triângulo da figura?', 10, { ...tri, hyp: 10 })],
  ['triângulo impossível', num('Quanto mede o cateto que falta na figura?', 5, { kind: 'right_triangle', legs: [12, null], hyp: 10 })],
  ['ângulos que passam de 180°', num('Quanto mede o ângulo que falta na figura?', 10, { kind: 'angles', values: [100, 90, null] })],
  ['área no lugar do perímetro', num('Qual é o perímetro do retângulo da figura?', 40, { kind: 'rectangle', width: 8, height: 5 })],
  ['parte pintada no lugar da branca', mc('Que fração da figura não está pintada?', ['3/8', '5/8'], 0, { kind: 'fraction', total: 8, filled: 3 })],
  ['paralelo calculado como série', num('Qual é a resistência equivalente do circuito da figura?', 6, { ...series, mode: 'parallel' })],
  ['camadas que não são do elemento', num('Quantos elétrons de valência tem o átomo da figura?', 2, { kind: 'atom', symbol: 'Na', shells: [2, 8, 2] })],
  ['item escondido diferente da resposta', mc('Que ser vivo completa a cadeia do esquema?', ['Cobra', 'Gavião'], 0, food)],
  ['nível trófico errado', mc('No esquema, quem é o consumidor secundário?', ['Gafanhoto', 'Sapo', 'Cobra'], 0, { ...food, hide: null })],
  ['esquema com tudo à mostra', mc('Que ser vivo falta no esquema?', ['Sapo', 'Gavião'], 0, { ...food, hide: null })],
  ['anos fora de ordem', short('Que fato falta na linha do tempo?', ['Estado Novo'], { ...vargas, events: [[1937, 'Estado Novo'], [1930, 'Revolução de 1930'], [1945, 'Fim do Estado Novo']], hide: 0 })],
  ['ano quase certo', num('Em que ano começou o Estado Novo, que falta na linha do tempo?', 1935, { ...vargas, hideYear: true }, { tolerance: 5 })],
  ['valor quase certo', num('Quantos kWh a escola gastou em maio, no gráfico?', 341, { kind: 'chart', title: 'Consumo', data: [['Abril', 310], ['Maio', 340]] })],
  ['imagem em verdadeiro ou falso', { type: 'true_false', prompt: 'No gráfico, abril vendeu mais que maio.', answer: true, explanation: '', figure: books }],
  ['manda olhar uma figura que não veio', { type: 'numeric', prompt: 'Observe a figura abaixo e calcule a área.', answer: 40, explanation: '' }],
];

describe('imagem nas questões', () => {
  it.each(BOAS.map((q) => [String(q['prompt']), q] as const))('mostra: %s', (_, q) => {
    expect(buildQuestion(q, base).figure).toBeTruthy();
  });
  it.each(RUINS)('descarta: %s', (_, q) => {
    expect(() => buildQuestion(q, base)).toThrow(/imagem|figura/);
  });
  it('questão que se resolve sozinha fica, só que sem a imagem errada', () => {
    const q = buildQuestion(num('Um triângulo retângulo tem catetos de 6 cm e 8 cm. Quanto mede a hipotenusa?', 10, { ...tri, legs: [6, 9] }), base);
    expect(q.figure).toBeUndefined();
    expect(buildQuestion({ type: 'multiple_choice', prompt: 'O gráfico de uma função do 2º grau é uma:', options: ['parábola', 'reta'], correct: [0], explanation: '' }, base).figure).toBeUndefined();
  });
  it('esquema e linha do tempo só com o que a lição ensinou', () => {
    const lesson = 'A Revolução de 1930 levou Vargas ao poder. Em 1937 ele criou o Estado Novo, que chegou ao fim em 1945.';
    const q = short('Que fato falta na linha do tempo?', ['Estado Novo'], vargas);
    expect(buildQuestion(q, { ...base, lessonText: lesson }).figure).toBeTruthy();
    expect(() => buildQuestion(q, { ...base, lessonText: lesson.replace('1945', 'poucos anos') })).toThrow(/ano que a lição/);
    expect(() => buildQuestion(mc('Quem completa a cadeia do esquema?', ['Sapo', 'Fungo'], 0, food), { ...base, lessonText: 'O capim faz fotossíntese.' })).toThrow(/não ensinou/);
  });
  it('dados estranhos nunca viram desenho', () => {
    for (const v of [null, 3, 'x', [], {}, { kind: 'foto', url: 'https://x' }, { kind: 'chart', title: 'x', data: [] }, { kind: 'chart', title: 'x', data: [['a', 1e12], ['b', 2]] }, { kind: 'graph' }, { kind: 'graph', a: 5, b: 0, c: -500 }, { kind: 'chain', items: ['a', 'a', 'b'], hide: 0 }, { kind: 'chain', items: ['a', 'b', 'c'], hide: 7 }, { kind: 'circuit', ohms: [0] }, { kind: 'atom', symbol: 'Xx' }]) expect(parseFigure(v), JSON.stringify(v)).toBeNull();
    const f = parseFigure({ kind: 'chain', items: ['<img src=x onerror=alert(1)>Capim', '[Sapo](javascript:alert(1))', 'Cobra'], hide: 1 });
    expect(JSON.stringify(f)).not.toMatch(/<|javascript/);
  });
  it('o que foi guardado volta igual do banco e pode ser lido de novo', async () => {
    const { repo } = await memoryRepo();
    await sampleTree(repo);
    const q = { ...buildQuestion(num('Qual é a hipotenusa do triângulo da figura?', 10, tri), { ...base }), conceptIds: ['c1'] };
    await repo.upsertQuestion(q);
    const back = await repo.getQuestion(q.id);
    expect(back!.figure).toEqual(q.figure);
    for (const b of BOAS) { const f = parseFigure(b['figure'])!; expect(parseFigure(JSON.parse(JSON.stringify(f)))).toEqual(f); }
  });
  it('a descrição não conta o que está escondido', () => {
    const say = (f: Raw) => describeFigure(parseFigure(f)!);
    expect(say(food)).toBe('Esquema: Capim → Gafanhoto → ? → Cobra.');
    expect(say(vargas)).toBe('Linha do tempo: 1930, Revolução de 1930; 1937, ?; 1945, Fim do Estado Novo.');
    expect(say(tri)).toBe('Triângulo retângulo com catetos 6 cm e 8 cm e hipotenusa ?.');
    expect(say({ kind: 'atom', symbol: 'Na', hideName: true })).not.toMatch(/Na\b|sódio/i);
    // Toda frase usada está na lista que a tela traduz.
    for (const b of BOAS) describeFigure(parseFigure(b['figure'])!, (k) => (expect(FIGURE_PHRASES).toContain(k), k));
  });
  it('o tutor sabe o que o estudante vê', () => {
    const q = buildQuestion(num('No gráfico, quantos livros foram emprestados em abril?', 20, books), base);
    expect(buildTutorRequest({ q, given: '15', feedback: [] }).messages[0]!.content).toContain('Gráfico de barras: Livros emprestados. Março: 12 livros');
  });
});

describe('o pedido da lição', () => {
  const ctx: LessonGenContext = {
    trackId: 't', trackTitle: 'Estatística', unitTitle: 'Gráficos', sourceText: '', materialId: null, pages: [], existingConcepts: [], level: 'basic',
    lesson: { id: 'l1', unitId: 'u1', ord: 1, kind: 'lesson', title: 'Ler um gráfico de barras', sections: [], conceptIds: [], estMinutes: 10, status: 'needs_content', origin: 'ai' },
    topic: { subject: 'Matemática', goal: 'Ler valores num gráfico.' },
  };
  it('explica as imagens num pedido só, e o modelo pequeno do computador não recebe', () => {
    expect(buildLessonRequest(ctx).messages[0]!.content).toContain('"kind":"chart"');
    expect(buildLessonRequest(ctx, { compact: true }).messages[0]!.content).not.toContain('"figure"');
  });
  it('cada matéria recebe só os desenhos dela', () => {
    const kinds = (subject: string) => [...buildLessonRequest({ ...ctx, topic: { subject, goal: 'x' } }).messages[0]!.content.matchAll(/"kind":"(\w+)"/g)].map((m) => m[1]);
    expect(kinds('Matemática')).toContain('right_triangle');
    expect(kinds('Matemática')).not.toContain('timeline');
    expect(kinds('História')).toEqual(['chain', 'timeline']);
    expect(kinds('Biologia')).toEqual(['chart', 'chain']);
    expect(kinds('Física')).toEqual(expect.arrayContaining(['circuit', 'forces', 'graph']));
    expect(kinds('Química')).toEqual(expect.arrayContaining(['atom']));
  });
  it('o exemplo do pedido não é o 3-4-5 que a IA copiava, e pede um cateto', () => {
    const text = buildLessonRequest(ctx).messages[0]!.content;
    const example = JSON.parse(/\{"kind":"right_triangle"[^}]*\}/.exec(text)![0]) as Record<string, unknown>;
    expect(example.legs).toEqual([8, null]);
    expect(buildQuestion(num('Na figura, quanto mede o outro cateto?', 15, example), base)).toMatchObject({ figure: { kind: 'right_triangle' } });
    expect(text).toContain('Cada imagem pergunta uma coisa diferente');
  });
  it('duas perguntas iguais em imagens diferentes não são repetidas', () => {
    const text = 'Num gráfico de barras, cada barra mostra uma quantidade, e a altura dela diz o valor. Para ler, procure o nome embaixo da barra e siga até o topo. '.repeat(6);
    const q = (values: number[], answer: number) => num('No gráfico, quantos livros a turma leu ao todo?', answer, { kind: 'chart', title: 'Livros lidos', data: values.map((v, i) => [`${i + 1}º A`, v]) });
    const g = parseGeneratedLesson({
      sections: [{ kind: 'intro', title: 'Barras', body: 'Por que o jornal usa barras?' }, { kind: 'explanation', title: 'Ler', body: text }], concepts: [],
      questions: [q([3, 4], 7), q([5, 6], 11), q([5, 6], 11), q([2, 2], 4), q([2, 7], 9), q([1, 7], 8), q([9, 9], 20)],
    }, ctx);
    expect(g.questions).toHaveLength(5);
    expect(g.rejected.map((r) => r.reason).sort()).toEqual(['imagem: a resposta não bate com a imagem', 'pergunta repetida']);
  });
});
