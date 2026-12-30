import { describe, expect, it } from 'vitest';
import {
  answerNotInSolution, buildLessonRequest, buildQuestion, factsFor, isReliableQuestion, parseGeneratedLesson, sameQuestion, taughtRubric, tenPercentAnswer, trophicSlip, withoutStockOpening,
  type LessonGenContext, type Question,
} from '../src';
import { CERTAS, ERRADAS } from './questoesBanco';

const base = { lessonId: 'l1', unitId: 'u1', conceptIds: ['c1'], sourceRefs: [] };
const ctx = (): LessonGenContext => ({
  trackId: 't', trackTitle: 'Cadeia alimentar', unitTitle: 'Conceitos', sourceText: '', materialId: null, pages: [], existingConcepts: [], level: 'beginner',
  lesson: { id: 'l1', unitId: 'u1', ord: 1, kind: 'lesson', title: 'Fluxo de energia', sections: [], conceptIds: [], estMinutes: 10, status: 'needs_content', origin: 'ai' },
  topic: { subject: 'Biologia', goal: 'Explicar a perda de energia.' },
});
const TEXT = 'Numa cadeia alimentar, a energia do Sol entra pelas plantas, que são os produtores. O gafanhoto come o capim e recebe só uma parte dessa energia, porque a planta já gastou o resto para viver e perdeu calor. O sapo come o gafanhoto e recebe menos ainda. Por isso existem muitos pés de capim, menos gafanhotos e poucos sapos. Fungos e bactérias são decompositores: eles devolvem os nutrientes ao solo, e as plantas usam de novo. A matéria circula, mas a energia vai num sentido só e se perde como calor em cada passagem. É como passar um balde furado de mão em mão: quem está no fim da fila recebe pouca água. Essa ideia explica por que quase nenhuma cadeia passa de cinco níveis, e por que comer plantas alimenta mais gente do que comer carne, usando a mesma área de plantação.';
const Q = [
  { type: 'true_false', prompt: 'O gafanhoto recebe toda a energia guardada no capim.', answer: false, explanation: 'Parte dela virou calor.' },
  { type: 'multiple_choice', prompt: 'Quem devolve os nutrientes ao solo?', options: ['Fungos', 'Sapos', 'Gafanhotos'], correct: [0], explanation: 'Fungos são decompositores.' },
  { type: 'fill_blank', prompt: 'Complete.', template: 'As plantas são {{0}}.', blanks: [['produtores', 'produtoras']], explanation: '' },
  { type: 'matching', prompt: 'Associe quem come quem.', pairs: [['Gafanhoto', 'Capim'], ['Sapo', 'Gafanhoto']], explanation: '' },
  { type: 'true_false', prompt: 'A matéria circula entre seres vivos e solo.', answer: true, explanation: 'Os nutrientes voltam ao solo.' },
];
const lesson = (over: { sections?: unknown[]; questions?: unknown[] } = {}) => ({ sections: [{ kind: 'intro', title: 'Um balde furado', body: 'Por que há tanto capim e tão poucos sapos?' }, { kind: 'explanation', title: 'A energia encolhe', body: TEXT }, ...(over.sections ?? [])], concepts: [], questions: [...Q, ...(over.questions ?? [])] });

describe('questões com erro que dá para provar', () => {
  it.each(ERRADAS.map((x) => [String(x.q['prompt']), x.q] as const))('barra: %s', (_, q) => {
    expect(() => buildQuestion(q, base)).toThrow();
  });
  it.each(CERTAS.map((q) => [String(q['prompt']), q] as const))('aceita: %s', (_, q) => {
    expect(() => buildQuestion(q, base)).not.toThrow();
  });
  it('a que já estava guardada sai do treino, e a do professor fica', () => {
    const pa = { id: 'q', ...base, type: 'multiple_choice', difficulty: 2, prompt: 'Qual das seguintes sequências é uma PA?', explanation: '', hints: [], variantGroup: null, origin: 'ai', validated: true, options: [{ id: 'a', text: '3, 7, 11, 15' }, { id: 'b', text: '5, 5, 5, 5' }, { id: 'c', text: '2, 4, 7, 11' }], correctOptionIds: ['a'] } as Question;
    expect(isReliableQuestion(pa)).toBe(false);
    expect(isReliableQuestion({ ...pa, origin: 'manual' })).toBe(true);
  });
});

describe('nível trófico', () => {
  it('conta a partir dos produtores, como nos livros', () => {
    for (const s of ['O terceiro nível trófico (consumidores terciários) recebe pouco.', 'Os consumidores primários são o 1º nível trófico.', 'n é o número do nível trófico (1 = consumidores primários)', 'Herbívoros ocupam o terceiro nível trófico.']) expect(trophicSlip(s), s).not.toBeNull();
    for (const s of [
      'Produtores (1º nível trófico), consumidores primários (2º nível trófico) e consumidores secundários (3º nível trófico).',
      'No primeiro nível trófico estão os produtores; no segundo nível trófico, os consumidores primários.',
      'A energia vai do primeiro nível trófico para os consumidores primários.',
      'O consumidor terciário não é o terceiro nível trófico.',
      'Os consumidores primários são o primeiro nível de consumidores.',
      'O 1º, o 2º e o 3º nível trófico são, respectivamente, produtores, consumidores primários e secundários.',
      'O ensino de nível 2 é para consumidores de energia.',
    ]) expect(trophicSlip(s), s).toBeNull();
  });
  it('regra dos 10%: só responde quando sabe de onde a energia sai e aonde chega', () => {
    expect(tenPercentAnswer('Os produtores têm 1.500 kcal. Quantas kcal chegam ao terceiro nível trófico pela regra dos 10%?')).toBeCloseTo(15);
    expect(tenPercentAnswer('Os produtores têm 1.500 kcal. Quantas kcal se perdem até o segundo nível trófico (regra dos 10%)?')).toBeNull();
    expect(tenPercentAnswer('Um ecossistema tem 1.500 kcal. Quanto passa adiante pela regra dos 10%?')).toBeNull();
  });
  it('o pedido já leva a numeração certa', () => {
    expect(factsFor('Cadeia Alimentar: Conceitos Iniciais', 'Fluxo de energia').join(' ')).toContain('consumidor terciário não é terceiro nível');
  });
});

describe('gabarito contra a resolução', () => {
  it('aceita outra unidade, porcentagem, fração e potência de 10', () => {
    expect(answerNotInSolution(0.25, '$1/4 = 25\\%$')).toBe(false);
    expect(answerNotInSolution(3e8, '$v = 3 \\cdot 10^8$')).toBe(false);
    expect(answerNotInSolution(1500, '$750 \\times 2 = 1.500$')).toBe(false);
    expect(answerNotInSolution(43, '$3 + 9 \\cdot 4 = 39$')).toBe(true);
    expect(answerNotInSolution(43, 'Some a razão nove vezes ao primeiro termo.')).toBe(false);
  });
});

describe('lição: só cobra o que ensinou, sem outro pedido de IA', () => {
  it('tira da dissertativa o critério que a lição nunca explicou', () => {
    const g = parseGeneratedLesson(lesson({ questions: [{ type: 'essay', prompt: 'Explique o papel dos decompositores.', modelAnswer: 'Devolvem nutrientes.', rubric: ['Cita fungos e bactérias', 'Cita o fechamento dos ciclos biogeoquímicos', 'Usa linguagem clara'] }] }), ctx());
    const essay = g.questions.find((q) => q.type === 'essay');
    expect(essay?.type === 'essay' && essay.rubric).toEqual(['Cita fungos e bactérias', 'Usa linguagem clara']);
    expect(taughtRubric(['Cita o fechamento dos ciclos biogeoquímicos'], TEXT)).toEqual([]);
  });
  it('tira a questão que repete a pergunta rápida e a do "a única", mas nunca deixa menos de cinco', () => {
    const check = { kind: 'check', body: '', check: { prompt: 'O que é uma cadeia alimentar?', options: ['Sequência de quem come quem', 'Grupo de animais que migram juntos', 'Tipo de solo'], correct: 0, explanation: 'Mostra quem come quem.' } };
    const copy = { type: 'multiple_choice', prompt: 'O que é uma cadeia alimentar?', options: ['Grupo de animais que migram juntos', 'Sequência de quem come quem', 'Uma floresta'], correct: [1], explanation: '' };
    const only = { type: 'true_false', prompt: 'A energia solar é a única fonte de energia para todos os níveis da cadeia alimentar.', answer: false, explanation: '' };
    const g = parseGeneratedLesson(lesson({ sections: [check], questions: [copy, only] }), ctx());
    expect(g.questions).toHaveLength(5);
    expect(g.rejected.map((r) => r.reason).sort()).toEqual(['"a única" em verdadeiro ou falso é discutível', 'repete a pergunta rápida da lição']);
    const few = parseGeneratedLesson({ ...lesson({ sections: [check] }), questions: [...Q.slice(0, 3), copy, only] }, ctx());
    expect(few.questions).toHaveLength(5);
  });
  it('frase com o nível trocado sai da lição sem refazer tudo', () => {
    const g = parseGeneratedLesson(lesson({ sections: [
      { kind: 'example', title: 'No pasto', body: 'O capim alimenta o boi. Os consumidores primários são o primeiro nível trófico. O boi alimenta a onça.' },
      { kind: 'formula', title: 'Regra dos 10%', formula: 'E_n = E_1 \\times 0{,}1^{n-1}', variables: [{ symbol: 'n', meaning: 'número do nível trófico (1 = consumidores primários)' }], body: '' },
    ] }), ctx());
    expect(g.sections.find((s) => s.kind === 'example')!.body).toBe('O capim alimenta o boi. O boi alimenta a onça.');
    expect(g.sections.find((s) => s.kind === 'formula')!.variables![0]!.meaning).toBe('número do nível trófico');
  });
  it('perguntas parecidas com números diferentes não são a mesma', () => {
    expect(sameQuestion('Um carro anda 150 km em 2 horas. Qual a velocidade média?', 'Um carro anda 90 km em 3 horas. Qual a velocidade média?')).toBe(false);
    expect(sameQuestion('Quem ocupa o segundo nível trófico da cadeia?', 'Quem ocupa o segundo nível trófico na cadeia?')).toBe(true);
  });
  it('o pedido diz as regras e continua um só', () => {
    const { system, messages } = buildLessonRequest(ctx());
    expect(system).toContain('REGRAS DAS QUESTÕES');
    expect(system).toContain('Nunca comece com "Nesta lição"');
    expect(messages).toHaveLength(1);
  });
});

describe('abertura da lição', () => {
  it('sai o título e a frase de sempre, e fica o assunto', () => {
    const s = withoutStockOpening({ kind: 'intro', title: 'Objetivo da lição', body: 'Nesta lição você vai aprender o que é PA. Uma escada tem degraus da mesma altura, e uma PA cresce assim.' });
    expect(s.title).toBeUndefined();
    expect(s.body).toBe('Uma escada tem degraus da mesma altura, e uma PA cresce assim.');
    expect(withoutStockOpening({ kind: 'summary', title: 'Resumo da lição', body: '- Um' }).title).toBeUndefined();
  });
  it('não mexe no que já está bom nem deixa a abertura vazia', () => {
    const only = { kind: 'intro' as const, title: 'PA no dia a dia', body: 'Nesta lição você vai aprender o que é uma PA.' };
    expect(withoutStockOpening(only)).toBe(only);
    const text = { kind: 'explanation' as const, title: 'Introdução', body: 'Hoje, o Brasil usa o real. Antes usava outras moedas, e os preços subiam todo dia.' };
    expect(withoutStockOpening(text)).toBe(text);
  });
});
