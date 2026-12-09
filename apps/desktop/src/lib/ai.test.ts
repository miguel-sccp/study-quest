import { describe, expect, it } from 'vitest';
import initSqlJs from 'sql.js';
import { AiRouter, Repo, SqlJsDriver, buildTutorRequest, parseTopicOutline, topicOutlineToTrackTree, type AiTransport, type TrackTree } from '@sq/core';
import { generateLesson, lessonGenContext, outlineTopic } from './ai';

async function setup() {
  const SQL = await initSqlJs();
  const repo = await Repo.open(await SqlJsDriver.create(SQL));
  const subj = await repo.createSubject('Biologia', '#4ade80');
  const tree: TrackTree = {
    track: { id: 't1', subjectId: subj.id, materialId: 'm1', title: 'Apostila', description: '', status: 'active', origin: 'material', createdAt: new Date().toISOString() },
    units: [{ id: 'u1', trackId: 't1', ord: 1, title: 'Citologia', summary: '', difficulty: 2, importance: 3, estMinutes: 20, prerequisiteIds: [], sourceRefs: [] }],
    concepts: [{ id: 'c1', trackId: 't1', unitId: 'u1', name: 'Célula', definition: 'menor unidade', kind: 'definition', sourceRefs: [] }],
    lessons: [{
      id: 'l1', unitId: 'u1', ord: 1, kind: 'lesson', title: 'A célula', conceptIds: ['c1'], estMinutes: 10, status: 'needs_content', origin: 'material',
      sections: [{ kind: 'source_text', title: 'Do material (p. 2–3)', body: 'A célula é a menor unidade dos seres vivos.', sourceRefs: [{ materialId: 'm1', page: 2 }] }],
    }],
    questions: [],
  };
  await repo.saveMaterial({ id: 'm1', subjectId: subj.id, title: 'Apostila', fileName: 'a.pdf', mimeType: 'application/pdf', sizeBytes: 10, sha256: 'x', pageCount: 3, status: 'structured', warnings: [], importedAt: new Date().toISOString() }, []);
  await repo.saveTrackTree(tree);
  await repo.saveAiProvider({ id: 'p1', kind: 'openai', name: 'Teste', model: 'm', baseUrl: null, params: {}, priority: 0, enabled: true, monthlyBudgetUsd: null, createdAt: new Date().toISOString() });
  return repo;
}

const LONG = 'Todos os seres vivos são formados por células, desde uma bactéria, que tem uma célula só, até o corpo humano, que tem trilhões delas. Dizer que a célula é a unidade estrutural significa que ela é o tijolo que forma tecidos e órgãos. Dizer que é a unidade funcional significa que é nela que acontecem as funções da vida: obter energia, crescer, responder a estímulos e se reproduzir. Um exemplo: quando você se corta, células da pele se dividem para fechar a ferida. Nenhuma parte menor que a célula, sozinha, consegue fazer tudo isso. Por isso a célula é a base da biologia e aparece em quase todos os outros assuntos, como genética, fisiologia e evolução. Entender a célula ajuda a entender o funcionamento de todo o corpo e de qualquer ser vivo.';
const reply = JSON.stringify({
  sections: [
    { kind: 'intro', body: 'Vamos conhecer a célula, base de todos os seres vivos.', page: 2 },
    { kind: 'explanation', body: 'A célula é a menor unidade estrutural e funcional.', page: 3 },
    { kind: 'explanation', body: LONG, page: 3 },
    { kind: 'summary', body: 'Toda forma de vida conhecida é feita de células.' },
  ],
  concepts: [{ name: 'célula', definition: 'menor unidade dos seres vivos' }],
  questions: [
    { type: 'true_false', concept: 'Célula', variant: 'definicao', prompt: 'A célula é a menor unidade dos seres vivos.', answer: true, explanation: 'Segundo o material.', page: 2 },
    { type: 'multiple_choice', concept: 'Célula', variant: 'definicao', prompt: 'O que é a célula?', options: ['Um órgão', 'A menor unidade dos seres vivos', 'Um tecido'], correct: [1], page: 9 },
    { type: 'numeric', prompt: 'Quanto é 2+2?', answer: 'quatro' },
    { type: 'true_false', prompt: 'Todo ser vivo é formado por células.', answer: true, page: 2 },
  ],
});

describe('lesson generation flow', () => {
  it('sends only the lesson text, validates the reply and stores a ready lesson', async () => {
    const repo = await setup();
    let sent = '';
    const transport: AiTransport = async (_t, req) => {
      sent = req.messages[0]!.content;
      return { text: reply, tokensIn: 100, tokensOut: 200, model: 'm' };
    };
    const ctx = await lessonGenContext(repo, 'l1');
    expect(ctx.pages).toEqual([2, 3]);
    expect(ctx.sourceText).toContain('[p. 2] A célula');
    const r = await generateLesson(repo, new AiRouter(repo, transport), ctx);
    expect(sent).toContain('A célula é a menor unidade dos seres vivos.');
    expect(r.generated.rejected).toHaveLength(1);

    const lesson = (await repo.getLesson('l1'))!;
    expect(lesson.status).toBe('ready');
    expect(lesson.sections.map((s) => s.kind)).toEqual(['intro', 'explanation', 'explanation', 'summary', 'source_text']);
    expect(lesson.sections[1]!.sourceRefs![0]!.page).toBe(3);
    const qs = await repo.getQuestionsForLesson('l1');
    expect(qs).toHaveLength(3);
    // Existing concept reused (no duplicate), page 9 is outside the lesson and is dropped.
    expect(qs.every((q) => q.conceptIds[0] === 'c1')).toBe(true);
    expect(qs.find((q) => q.type === 'multiple_choice')!.sourceRefs).toEqual([]);
    expect((await repo.getTrackTree('t1'))!.concepts).toHaveLength(1);
    expect((await repo.aiSpendSince('2000-01-01')).calls).toBe(1);
  });

  it('keeps the lesson untouched when the reply is unusable (after one retry)', async () => {
    const repo = await setup();
    let calls = 0;
    const transport: AiTransport = async () => { calls++; return { text: 'Não consigo ajudar com isso.', tokensIn: 5, tokensOut: 5, model: 'm' }; };
    const ctx = await lessonGenContext(repo, 'l1');
    await expect(generateLesson(repo, new AiRouter(repo, transport), ctx)).rejects.toMatchObject({ code: 'invalid_response' });
    expect((await repo.getLesson('l1'))!.status).toBe('needs_content');
    // O builtin (IA do Study Quest) e o provedor de teste: 2 por tentativa, 1 nova tentativa só.
    expect(calls).toBe(4);
  });

  it('lição fraca: pede de novo dizendo o que faltou e salva a boa', async () => {
    const repo = await setup();
    const weak = JSON.stringify({ sections: [{ kind: 'intro', body: 'Nesta lição vamos aprender sobre a célula.' }, { kind: 'explanation', body: 'A célula é importante.' }], questions: [{ type: 'true_false', prompt: 'A célula é importante.', answer: true }] });
    const sent: string[] = [];
    const transport: AiTransport = async (_t, req) => {
      sent.push(req.messages[0]!.content);
      return { text: sent.length <= 2 ? weak : reply, tokensIn: 5, tokensOut: 5, model: 'm' };
    };
    const ctx = await lessonGenContext(repo, 'l1');
    await generateLesson(repo, new AiRouter(repo, transport), ctx);
    expect(sent.at(-1)).toContain('recusada por estes problemas');
    expect(sent.at(-1)).toContain('pouco conteúdo');
    expect((await repo.getLesson('l1'))!.status).toBe('ready');
  });

  it('tutor prompt carries the question, the answer and the expected answer', () => {
    const req = buildTutorRequest({
      q: { id: 'q', type: 'numeric', answer: 3.5, unit: 'm', lessonId: null, unitId: 'u', conceptIds: [], difficulty: 2, prompt: 'Quanto mede?', explanation: '', hints: [], variantGroup: null, sourceRefs: [], origin: 'manual', validated: true },
      given: '35',
      feedback: ['Confira a vírgula.'],
    });
    const c = req.messages[0]!.content;
    expect(c).toContain('Quanto mede?');
    expect(c).toContain('RESPOSTA DO ESTUDANTE: 35');
    expect(c).toMatch(/RESPOSTA ESPERADA: 3,5/);
  });
});

describe('estudar por matéria e tema', () => {
  it('monta a trilha sem material e gera a lição a partir do objetivo', async () => {
    const repo = await setup();
    const subj = (await repo.listSubjects())[0]!;
    const sent: string[] = [];
    const outline = JSON.stringify({ title: 'Células', units: [{ title: 'Básico', difficulty: 1, lessons: [{ title: 'O que é a célula', goal: 'Saber o que é uma célula.', minutes: 10 }] }] });
    const transport: AiTransport = async (_t, req) => {
      sent.push(req.messages[0]!.content);
      return { text: sent.length === 1 ? outline : reply, tokensIn: 10, tokensOut: 20, model: 'm' };
    };
    const router = new AiRouter(repo, transport);
    const input = { subject: 'Biologia', topic: 'Citologia', level: 'beginner' as const, size: 'short' as const };
    const { outline: o } = await outlineTopic(router, input);
    const tree = topicOutlineToTrackTree(parseTopicOutline(JSON.parse(outline), input), { subjectId: subj.id, input });
    expect(o.units[0]!.lessons[0]!.title).toBe('O que é a célula');
    await repo.saveTrackTree(tree);
    const ctx = await lessonGenContext(repo, tree.lessons[0]!.id);
    expect(ctx.topic).toEqual({ subject: 'Biologia', goal: 'Saber o que é uma célula.', focus: undefined });
    expect(ctx.level).toBe('beginner');
    await generateLesson(repo, router, ctx);
    expect(sent[1]).toContain('OBJETIVO DA LIÇÃO: Saber o que é uma célula.');
    const lesson = (await repo.getLesson(tree.lessons[0]!.id))!;
    expect(lesson.status).toBe('ready');
    expect(lesson.sections.some((s) => s.external)).toBe(false);
    expect((await repo.getQuestionsForLesson(lesson.id)).length).toBeGreaterThan(0);
  });
});

describe('recommendedModel', () => {
  it('picks the strongest model the provider offers', async () => {
    const { recommendedModel } = await import('./ai');
    expect(recommendedModel('groq', ['llama-3.1-8b-instant', 'openai/gpt-oss-20b', 'openai/gpt-oss-120b'])).toBe('openai/gpt-oss-120b');
    expect(recommendedModel('groq', ['llama-3.1-8b-instant', 'qwen/qwen3.8-27b'])).toBe('qwen/qwen3.8-27b');
    expect(recommendedModel('ollama', ['llama3.1:8b', 'qwen2.5:14b', 'gemma3:4b'])).toBe('llama3.1:8b');
    expect(recommendedModel('ollama', ['qwen2.5:14b', 'gemma3:27b'])).toBe('qwen2.5:14b');
    expect(recommendedModel('gemini', ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-3.0-pro'])).toBe('gemini-3.0-pro');
    expect(recommendedModel('anthropic', ['claude-haiku-5-5', 'claude-sonnet-4-5', 'claude-sonnet-5-5'])).toBe('claude-sonnet-5-5');
    expect(recommendedModel('openai', [])).toBeNull();
  });
});
