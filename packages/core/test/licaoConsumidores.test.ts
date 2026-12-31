import { describe, expect, it } from 'vitest';
import { buildQuestion, cleanMd, isReliableQuestion, matchAnswer, orderSlip, weakReason, type Question } from '../src';

/** Defeitos vistos na lição "Consumidores secundários", criada no app em 30/12/2026. */
const base = { lessonId: 'l1', unitId: 'u1', conceptIds: ['c1'], sourceRefs: [] };
const LEVELS = ['Produtor', 'Consumidor primário', 'Consumidor secundário', 'Consumidor terciário'];
const SEQ = 'A sequência correta é: Produtor → Consumidor primário → Consumidor secundário → Consumidor terciário.';
const order = (items: string[], explanation: string) => ({ type: 'ordering', prompt: 'Ordene os níveis tróficos do mais baixo ao mais alto.', orderBy: 'size', items, keys: items.map((_, i) => i + 1), explanation });

describe('ordenar', () => {
  it('barra o gabarito embaralhado, na questão nova e na guardada', () => {
    const bad = [LEVELS[3]!, LEVELS[2]!, LEVELS[0]!, LEVELS[1]!];
    expect(() => buildQuestion(order(bad, SEQ), base)).toThrow(/ordem/);
    expect(() => buildQuestion(order(bad, ''), base)).toThrow(/ordem/);
    const good = buildQuestion(order(LEVELS, SEQ), base) as Extract<Question, { type: 'ordering' }>;
    expect(isReliableQuestion(good)).toBe(true);
    expect(isReliableQuestion({ ...good, items: [good.items[3]!, good.items[2]!, good.items[0]!, good.items[1]!] })).toBe(false);
  });
  it('compara com a sequência da explicação em qualquer matéria', () => {
    const facts = ['Revolução de 1930', 'Estado Novo', 'Fim da Era Vargas'];
    expect(orderSlip([facts[1]!, facts[0]!, facts[2]!], 'Revolução de 1930 → Estado Novo (1937) → Fim da Era Vargas.')).not.toBeNull();
    expect(orderSlip(facts, 'Revolução de 1930 → Estado Novo (1937) → Fim da Era Vargas.')).toBeNull();
    expect(orderSlip(facts, 'O Estado Novo veio depois da Revolução de 1930 e antes do Fim da Era Vargas.')).toBeNull();
    expect(orderSlip(['grama', 'quilo', 'tonelada'], 'Do maior para o menor: tonelada → quilo → grama.')).toBeNull();
    expect(orderSlip([...LEVELS].reverse(), 'A energia diminui a cada nível.')).toBeNull();
  });
});

describe('resposta digitada', () => {
  it('"10%", "10 %" e "10 por cento" são a mesma', () => {
    for (const [given, right] of [['10%', '10 %'], ['10 %', '10%'], ['10 por cento', '10 %'], ['12,5%', '12,5 %']] as const) expect(matchAnswer(given, [right]).match, given).not.toBe('none');
    for (const given of ['1%', '100%', '20 %', '0,1%']) expect(matchAnswer(given, ['10 %']).match, given).toBe('none');
  });
  it('não pede para escolher de uma lista que não aparece', () => {
    const q = (prompt: string, more = {}) => ({ type: 'short_answer', prompt, accepted: ['minhoca'], explanation: '', ...more });
    expect(() => buildQuestion(q('Qual animal abaixo atua como decompositor no solo?'), base)).toThrow(/lista/);
    expect(() => buildQuestion(q('Qual dos seguintes animais vive no solo?'), base)).toThrow(/lista/);
    for (const ok of ['Que animal vive abaixo da terra e areja o solo?', 'Qual destes vive no solo: águia, minhoca ou sapo?', 'Que animal areja o solo?']) expect(() => buildQuestion(q(ok), base), ok).not.toThrow();
  });
});

describe('texto e repetição', () => {
  it('troca o "\\n" escrito por quebra de linha e deixa a fórmula em paz', () => {
    expect(cleanMd('Produtores são o 1º nível.\\n- Consumidores primários vêm depois.\\n\\nFim.\\n')).toBe('Produtores são o 1º nível.\n- Consumidores primários vêm depois.\n\nFim.\n');
    for (const s of ['$a \\neq b$', '$\\nu = 3$', '$x \\notin A$', '$\\nabla f$']) expect(cleanMd(s)).toBe(s);
  });
  it('a conta igual à da pergunta rápida e o número já escrito na frase são fracas', () => {
    const check = [{ prompt: 'Se os produtores têm 5 000 kcal, quantas kcal chegam aos consumidores secundários?', answer: '50' }];
    const num = (prompt: string) => buildQuestion({ type: 'numeric', prompt, answer: 50, solution: '', explanation: '' }, base);
    const lesson = 'Cada nível recebe 10% da energia do anterior.';
    expect(weakReason(num('Em um ecossistema, os produtores armazenam 5 000 kcal. Quantas kcal chegam aos consumidores secundários?'), lesson, check, [])).toMatch(/pergunta rápida/);
    const other = buildQuestion({ type: 'numeric', prompt: 'Em um ecossistema, os produtores armazenam 8 000 kcal. Quantas kcal chegam aos consumidores secundários?', answer: 80, solution: '', explanation: '' }, base);
    expect(weakReason(other, lesson, check, [])).toBeNull();
    const blank = (template: string) => buildQuestion({ type: 'fill_blank', prompt: 'Complete a frase:', template, blanks: [['10 %', '10%']], explanation: '' }, base);
    expect(weakReason(blank('Na regra dos 10%, apenas {{0}} da energia passa ao próximo nível.'), lesson, [], [])).toMatch(/enunciado/);
    expect(weakReason(blank('De um nível para o outro passam só {{0}} da energia.'), lesson, [], [])).toBeNull();
  });
});
