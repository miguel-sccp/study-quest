import { describe, expect, it } from 'vitest';
import {
  BUILTIN_AI_ID,
  AiError,
  AiRouter,
  applyGeneratedLesson,
  buildLessonRequest,
  buildQuestion,
  extractJson,
  grade,
  isLocalAiKind,
  LessonQualityError,
  parseGeneratedLesson,
  type AiTarget,
  type AiTransport,
  type LessonGenContext,
} from '../src';
import { memoryRepo, sampleTree } from './helpers';

const base = { lessonId: 'l1', unitId: 'u1', conceptIds: ['c1'], sourceRefs: [] };

/** Explicação de verdade (passa no mínimo de qualidade) para testes que olham outra coisa. */
const LONG = 'A respiração celular acontece em etapas. Primeiro a glicose é quebrada no citoplasma, liberando um pouco de energia. Depois, dentro da mitocôndria, o ciclo de Krebs e a cadeia respiratória usam o oxigênio para produzir muito ATP. Por isso células que gastam muita energia, como as do músculo e do coração, têm muitas mitocôndrias. Um exemplo: quando você corre, as fibras musculares aumentam a respiração e pedem mais oxigênio, e é por isso que a respiração acelera. Sem oxigênio, a célula produz pouco ATP e acumula ácido lático, que causa a sensação de cansaço. Para lembrar: a mitocôndria é a usina da célula porque transforma a energia guardada nos alimentos em ATP, a moeda de energia que a célula gasta para se mover, crescer, fabricar proteínas e transportar substâncias. Quanto mais trabalho a célula faz, mais ATP precisa, e mais mitocôndrias ela tende a ter. Treinar exercícios aeróbicos, por exemplo, aumenta o número de mitocôndrias nos músculos.';
const EXTRA_QS = [
  { type: 'true_false', prompt: 'Células musculares têm muitas mitocôndrias.', answer: true },
  { type: 'true_false', prompt: 'A cadeia respiratória dispensa oxigênio.', answer: false },
];
/** Acrescenta ao fim uma explicação longa e 2 questões. */
const rich = <T extends { sections?: unknown[]; questions?: unknown[] }>(raw: T): T => ({ ...raw, sections: [...(raw.sections ?? []), { kind: 'explanation', body: LONG }], questions: [...(raw.questions ?? []), ...EXTRA_QS] });

describe('buildQuestion (validation of generated questions)', () => {
  it('builds every type and the declared answer is graded correct', () => {
    const raw = [
      { type: 'multiple_choice', prompt: 'Qual organela produz ATP?', options: ['Ribossomo', 'Mitocôndria', 'Lisossomo'], correct: [1], explanation: 'Respiração.' },
      { type: 'true_false', prompt: 'A mitocôndria produz ATP.', answer: true },
      { type: 'fill_blank', template: 'A {{0}} produz ATP.', blanks: [['mitocôndria']] },
      { type: 'short_answer', prompt: 'Que organela produz ATP?', accepted: ['mitocôndria'] },
      { type: 'numeric', prompt: 'Quanto é 1,5 + 2?', answer: 3.5 },
      { type: 'ordering', prompt: 'Ordene', orderBy: 'time', items: ['Descobrimento', 'Independência', 'República'], keys: [1500, 1822, 1889] },
      { type: 'matching', prompt: 'Associe', pairs: [['Mitocôndria', 'ATP'], ['Ribossomo', 'Proteínas']] },
      { type: 'find_error', prompt: 'Ache o erro', steps: ['2x = 6', 'x = 6 - 2', 'x = 4'], wrongStep: 1, correction: 'Divida por 2: x = 3.' },
      { type: 'essay', prompt: 'Explique a respiração celular.', modelAnswer: 'Processo...', rubric: ['cita ATP'] },
    ];
    const types = raw.map((r) => buildQuestion(r, base).type);
    expect(types).toEqual(['multiple_choice', 'true_false', 'fill_blank', 'short_answer', 'numeric', 'ordering', 'matching', 'find_error', 'essay']);
    const mc = buildQuestion(raw[0], base);
    expect(grade(mc, { type: 'multiple_choice', optionIds: ['b'] }).correct).toBe(true);
    expect(mc.origin).toBe('ai');
  });

  it('rejects inconsistent or incomplete questions', () => {
    const bad = [
      { type: 'multiple_choice', prompt: 'Qual?', options: ['A', 'B'], correct: [5] },
      { type: 'multiple_choice', prompt: 'Qual?', options: ['A', 'a'], correct: [0] },
      { type: 'fill_blank', template: 'Sem marcador', blanks: [['x']] },
      { type: 'numeric', prompt: 'Quanto?', answer: '3' },
      { type: 'true_false', prompt: 'Verdade?', answer: 'sim' },
      { type: 'find_error', prompt: 'Erro', steps: ['a', 'b'], wrongStep: 7, correction: 'c' },
      { type: 'hack', prompt: 'x' },
      { type: 'short_answer', prompt: 'Qual?', accepted: ['abc'], keywords: ['xyz'] },
    ];
    for (const b of bad) expect(() => buildQuestion(b, base)).toThrow();
  });

  it('strips HTML and links from generated text', () => {
    const qn = buildQuestion({ type: 'true_false', prompt: 'Veja <script>alert(1)</script>[aqui](javascript:alert(1)) ![x](http://a/b.png)', answer: false }, base);
    expect(qn.prompt).not.toMatch(/<script|javascript:|http/);
  });
});

describe('parseGeneratedLesson', () => {
  const ctx = (): LessonGenContext => ({
    trackId: 't',
    trackTitle: 'Bio',
    unitTitle: 'Organelas',
    lesson: { id: 'l1', unitId: 'u1', ord: 1, kind: 'lesson', title: 'Mitocôndria', sections: [{ kind: 'source_text', title: 'Do material (p. 2)', body: 'texto' }], conceptIds: ['c1'], estMinutes: 10, status: 'needs_content', origin: 'material' },
    sourceText: '[p. 2] A mitocôndria produz ATP.',
    materialId: 'm1',
    pages: [2],
    existingConcepts: [{ id: 'c1', trackId: 't', unitId: 'u1', name: 'Mitocôndria', definition: 'x', kind: 'concept', sourceRefs: [] }],
  });

  it('parses interactive sections (formula, worked example, quick check) and drops broken ones', () => {
    const g = parseGeneratedLesson(
      rich({
        sections: [
          { kind: 'intro', body: 'Vamos medir a velocidade média de um objeto.' },
          { kind: 'formula', title: 'Velocidade média', formula: '$v = \\frac{\\Delta s}{\\Delta t}$', variables: [{ symbol: 'v', meaning: 'velocidade média' }, { symbol: '', meaning: 'x' }], body: '' },
          { kind: 'formula', body: 'sem fórmula, descartada' },
          { kind: 'worked_example', body: 'Um carro anda 100 m em 20 s.', steps: ['$v = 100 / 20$', '$v = 5$ m/s'] },
          { kind: 'worked_example', body: 'Só um passo, descartado.', steps: ['x'] },
          { kind: 'check', body: '', check: { prompt: 'Qual a unidade de v no SI?', options: ['m/s', 'km', 's'], correct: 0, explanation: 'Distância por tempo.' } },
          { kind: 'check', body: '', check: { prompt: 'Resposta fora da lista?', options: ['a', 'b'], correct: 5 } },
        ],
        questions: [{ type: 'true_false', concept: 'Mitocôndria', prompt: 'A velocidade média é distância sobre tempo.', answer: true }],
      }),
      ctx(),
    );
    expect(g.sections.map((s) => s.kind)).toEqual(['intro', 'formula', 'worked_example', 'check', 'explanation']);
    expect(g.sections[1]!.formula).toBe('v = \\frac{\\Delta s}{\\Delta t}');
    expect(g.sections[1]!.variables).toEqual([{ symbol: 'v', meaning: 'velocidade média' }]);
    expect(g.sections[2]!.steps).toHaveLength(2);
    expect(g.sections[3]!.check).toEqual({ prompt: 'Qual a unidade de v no SI?', options: ['m/s', 'km', 's'], correct: 0, explanation: 'Distância por tempo.' });
  });

  it('keeps valid items, reuses concepts, drops bad page refs and reports rejected questions', () => {
    const reply = '```json\n' + JSON.stringify(rich({
      sections: [
        { kind: 'intro', title: 'Introdução', body: 'A mitocôndria é a usina da célula.', page: 2 },
        { kind: 'explanation', body: 'Ela realiza a respiração celular e produz ATP.', page: 99 },
        { kind: 'curiosity', body: 'Tem DNA próprio, herdado da mãe.' },
        { kind: 'html', body: 'ignorado' },
      ],
      concepts: [{ name: 'mitocondria', definition: 'Organela que produz ATP' }, { name: 'ATP', definition: 'Molécula de energia', kind: 'definition', page: 2 }],
      questions: [
        { type: 'true_false', concept: 'ATP', prompt: 'ATP armazena energia.', answer: true, page: 2 },
        { type: 'multiple_choice', prompt: 'Qual?', options: ['A'], correct: [0] },
      ],
    })) + '\n```';
    const g = parseGeneratedLesson(extractJson(reply), ctx());
    expect(g.sections.map((s) => s.kind)).toEqual(['intro', 'explanation', 'curiosity', 'explanation']);
    expect(g.sections[1]!.sourceRefs).toEqual([]);
    expect(g.sections[2]!.external).toBe(true);
    expect(g.newConcepts.map((c) => c.name)).toEqual(['ATP']);
    expect(g.conceptIds).toContain('c1');
    expect(g.questions).toHaveLength(3);
    expect(g.questions[0]!.conceptIds).toEqual([g.newConcepts[0]!.id]);
    expect(g.questions[0]!.sourceRefs[0]!.page).toBe(2);
    expect(g.rejected).toHaveLength(1);
    const lesson = applyGeneratedLesson(ctx().lesson, g);
    expect(lesson.status).toBe('ready');
    expect(lesson.sections.at(-1)!.title).toBe('Texto original do material (p. 2)');
  });

  it('saves new concepts under the lesson track even when the unit has no concepts yet', () => {
    const c = { ...ctx(), existingConcepts: [], lesson: { ...ctx().lesson, conceptIds: [] } };
    const g = parseGeneratedLesson(rich({
      sections: [{ kind: 'explanation', body: 'A mitocôndria produz ATP para a célula.' }],
      concepts: [{ name: 'ATP', definition: 'Molécula de energia' }],
      questions: [{ type: 'true_false', concept: 'ATP', prompt: 'ATP armazena energia.', answer: true }],
    }), c);
    expect(g.newConcepts[0]!.trackId).toBe('t');
    expect(g.newConcepts[0]!.unitId).toBe('u1');
  });

  it('explicação um pouco curta: pede de novo na primeira vez e aceita na segunda', () => {
    const say = (what: string) => `A mitocôndria ${what} para a célula continuar viva, porque sem energia nada nela funciona, do transporte de substâncias até a divisão, e é por isso que o músculo, que gasta muito, tem tantas delas trabalhando ao mesmo tempo.`;
    const raw = {
      sections: [
        { kind: 'explanation', title: 'Energia', body: say('quebra a glicose com oxigênio e guarda a energia no ATP') },
        { kind: 'explanation', title: 'Onde', body: say('trabalha sem parar dentro do citoplasma') },
        { kind: 'example', title: 'Corrida', body: say('acelera durante uma corrida e produz mais ATP') },
        { kind: 'example', title: 'Coração', body: say('do coração nunca descansa e produz ATP o dia todo') },
      ],
      questions: ['produz ATP', 'usa oxigênio', 'fica no citoplasma', 'dá energia'].map((x) => ({ type: 'true_false', prompt: `A mitocôndria ${x}.`, answer: true, explanation: 'Está na lição.' })),
    };
    expect(() => parseGeneratedLesson(raw, ctx())).toThrow(/nenhuma explicação de verdade/);
    expect(parseGeneratedLesson(raw, ctx(), { lenient: true }).sections).toHaveLength(4);
  });

  it('recusa lição vazia, genérica ou repetida e diz o que faltou', () => {
    const weak = {
      sections: [
        { kind: 'intro', body: 'Nesta lição vamos aprender sobre a mitocôndria.' },
        { kind: 'explanation', body: '...' },
        { kind: 'explanation', body: 'A mitocôndria produz energia para a célula.' },
        { kind: 'explanation', body: 'A mitocôndria produz energia para a célula.' },
        { kind: 'summary', body: 'markdown' },
      ],
      questions: [{ type: 'true_false', prompt: 'A mitocôndria produz energia.', answer: true }],
    };
    let err: unknown;
    try { parseGeneratedLesson(weak, ctx()); } catch (e) { err = e; }
    expect(err).toBeInstanceOf(LessonQualityError);
    expect((err as LessonQualityError).problems.join(' ')).toMatch(/pouco conteúdo/);
    expect((err as LessonQualityError).problems.join(' ')).toMatch(/poucas questões/);
    // Com conteúdo de verdade passa, e o texto genérico e o repetido somem.
    const g = parseGeneratedLesson(rich(weak), ctx());
    expect(g.sections.map((s) => s.kind)).toEqual(['explanation', 'explanation']);
  });

  it('o novo pedido conta à IA o que faltou na tentativa anterior', () => {
    const req = buildLessonRequest(ctx(), { retryProblems: ['pouco conteúdo'] });
    expect(req.messages[0]!.content).toContain('recusada por estes problemas: pouco conteúdo');
    expect(req.system).toContain('QUALIDADE OBRIGATÓRIA');
  });

  it('fails when nothing usable came back', () => {
    expect(() => parseGeneratedLesson({ sections: [], questions: [] }, ctx())).toThrow();
    expect(() => extractJson('desculpe, não posso')).toThrow();
  });

  it('caps the material sent to the provider', () => {
    const c = ctx();
    c.sourceText = 'x'.repeat(50_000);
    expect(buildLessonRequest(c).messages[0]!.content.length).toBeLessThan(18_500);
    const compact = buildLessonRequest(c, { compact: true });
    expect(compact.messages[0]!.content.length).toBeLessThan(11_000);
    expect(compact.maxTokens).toBe(3500);
    expect(compact.messages[0]!.content).toContain('de 4 a 6');
  });
});

describe('AiRouter', () => {
  async function setup() {
    const { repo } = await memoryRepo();
    await repo.deleteAiProvider(BUILTIN_AI_ID);
    await sampleTree(repo);
    const now = new Date().toISOString();
    await repo.saveAiProvider({ id: 'p1', kind: 'openai', name: 'Primário', model: 'm1', baseUrl: null, params: { priceInPerM: 1, priceOutPerM: 2 }, priority: 0, enabled: true, monthlyBudgetUsd: null, createdAt: now });
    await repo.saveAiProvider({ id: 'p2', kind: 'gemini', name: 'Reserva', model: 'm2', baseUrl: null, params: {}, priority: 1, enabled: true, monthlyBudgetUsd: null, createdAt: now });
    return repo;
  }

  it('falls back to the next provider and logs both calls', async () => {
    const repo = await setup();
    const calls: string[] = [];
    const transport: AiTransport = async (t) => {
      calls.push(t.providerId);
      if (t.providerId === 'p1') throw new AiError('rate_limit', 'limite');
      return { text: 'ok', tokensIn: 10, tokensOut: 5, model: t.model };
    };
    const r = await new AiRouter(repo, transport).chat('test', { messages: [{ role: 'user', content: 'oi' }], maxTokens: 5 });
    expect(calls).toEqual(['p1', 'p2']);
    expect(r.providerId).toBe('p2');
    expect(r.attempts[0]!.code).toBe('rate_limit');
    const spend = await repo.aiSpendSince('2000-01-01');
    expect(spend.calls).toBe(2);
  });

  it('treats a reply that fails parsing as a failure and tries the next provider', async () => {
    const repo = await setup();
    const transport: AiTransport = async (t) => ({ text: t.providerId === 'p1' ? 'lixo' : '{"a":1}', tokensIn: 1_000_000, tokensOut: 0, model: t.model });
    const r = await new AiRouter(repo, transport).chat('test', { messages: [], maxTokens: 5 }, { parse: (x) => extractJson(x.text) });
    expect(r.value).toEqual({ a: 1 });
    // p1's tokens were still paid for: 1M input tokens at $1/M.
    expect((await repo.aiSpendSince('2000-01-01', 'p1')).costUsd).toBeCloseTo(1);
  });

  it('skips providers over their monthly budget and reports when none works', async () => {
    const repo = await setup();
    const p1 = (await repo.listAiProviders()).find((p) => p.id === 'p1')!;
    await repo.saveAiProvider({ ...p1, monthlyBudgetUsd: 0.5 });
    await repo.logAiUsage({ providerId: 'p1', task: 'x', model: 'm1', tokensIn: 0, tokensOut: 0, costUsd: 0.6, ok: true, errorCode: null });
    const calls: string[] = [];
    const transport: AiTransport = async (t) => {
      calls.push(t.providerId);
      throw new AiError('network', 'sem rede');
    };
    await expect(new AiRouter(repo, transport).chat('test', { messages: [], maxTokens: 5 })).rejects.toMatchObject({ code: 'network' });
    expect(calls).toEqual(['p2']);
  });

  it('treats a monthly budget of 0 as no limit', async () => {
    const repo = await setup();
    const p1 = (await repo.listAiProviders()).find((p) => p.id === 'p1')!;
    await repo.saveAiProvider({ ...p1, monthlyBudgetUsd: 0 });
    const transport: AiTransport = async (t) => ({ text: 'ok', tokensIn: 1, tokensOut: 1, model: t.model });
    expect((await new AiRouter(repo, transport).chat('test', { messages: [], maxTokens: 5 })).providerId).toBe('p1');
  });

  it('passes a local server address to the transport and costs nothing', async () => {
    const { repo } = await memoryRepo();
    await repo.deleteAiProvider(BUILTIN_AI_ID);
    const now = new Date().toISOString();
    // Even a price left in params is ignored: a model running on the student's computer is free.
    await repo.saveAiProvider({ id: 'loc', kind: 'ollama', name: 'Ollama', model: 'llama3.2', baseUrl: 'http://localhost:11434/v1', params: { priceInPerM: 5 }, priority: 0, enabled: true, monthlyBudgetUsd: null, createdAt: now });
    const seen: AiTarget[] = [];
    const transport: AiTransport = async (t) => {
      seen.push(t);
      return { text: 'ok', tokensIn: 2_000_000, tokensOut: 10, model: t.model };
    };
    const r = await new AiRouter(repo, transport).chat('test', { messages: [], maxTokens: 5 });
    expect(seen[0]).toMatchObject({ kind: 'ollama', baseUrl: 'http://localhost:11434/v1' });
    expect(r.costUsd).toBe(0);
    expect(isLocalAiKind('lmstudio') && !isLocalAiKind('groq')).toBe(true);
  });

  it('errors clearly without providers', async () => {
    const { repo } = await memoryRepo();
    await repo.deleteAiProvider(BUILTIN_AI_ID);
    await expect(new AiRouter(repo, async () => ({ text: '', tokensIn: 0, tokensOut: 0, model: '' })).chat('t', { messages: [], maxTokens: 1 })).rejects.toMatchObject({ code: 'no_provider' });
  });

  it('skips providers the person may not use (own AI is Premium) without calling them', async () => {
    const { repo } = await memoryRepo();
    await repo.deleteAiProvider(BUILTIN_AI_ID);
    await repo.saveAiProvider({ id: 'own', kind: 'ollama', name: 'Ollama', model: 'q', baseUrl: 'http://localhost:11434/v1', params: {}, priority: 0, enabled: true, monthlyBudgetUsd: null, createdAt: new Date().toISOString() });
    let calls = 0;
    const transport = async () => { calls++; return { text: 'ok', tokensIn: 1, tokensOut: 1, model: 'q' }; };
    const blocked = new AiRouter(repo, transport, undefined, (p) => p.kind !== 'ollama');
    await expect(blocked.chat('t', { messages: [], maxTokens: 1 })).rejects.toMatchObject({ code: 'premium' });
    expect(calls).toBe(0);
    const allowed = new AiRouter(repo, transport, undefined, () => true);
    expect((await allowed.chat('t', { messages: [], maxTokens: 1 })).providerId).toBe('own');
  });
});

describe('IA do Study Quest (pronta)', () => {
  it('vem ligada e em primeiro lugar, sem chave', async () => {
    const { repo } = await memoryRepo();
    const list = await new AiRouter(repo, async () => { throw new Error('x'); }).activeProviders();
    expect(list[0]).toMatchObject({ id: BUILTIN_AI_ID, kind: 'studyquest', enabled: true });
  });

  it('continua existindo ao restaurar um backup antigo', async () => {
    const { repo } = await memoryRepo();
    const backup = await repo.exportBackup();
    backup.version = 2;
    backup.tables['ai_provider'] = [];
    await repo.importBackup(backup);
    expect((await repo.listAiProviders()).map((p) => p.id)).toContain(BUILTIN_AI_ID);
  });
});
