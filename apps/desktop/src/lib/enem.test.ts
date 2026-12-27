import { describe, expect, it } from 'vitest';
import { AiRouter, ENEM_AREAS, type AiTransport, type EnemQuestion } from '@sq/core';
import { memoryRepo } from '../../../../packages/core/test/helpers';
import { AI_MOCK_FOR_EVERYONE, createEnemMock, enemScore, gradeEssay, type EnemMockRecord } from './enem';
import { summarizeEnem } from './monthlyReport';

const q = (n: number) => ({ topic: `T${n}`, text: `Texto-base da questão número ${n}, com comando claro.`, options: ['um', 'dois', 'três', 'quatro', 'cinco'], correct: n % 5, explanation: 'porque sim' });
const reply = (v: unknown) => ({ text: JSON.stringify(v), tokensIn: 1, tokensOut: 1, model: 'm' });

/** A "IA" que confere: lê as alternativas embaralhadas do pedido e responde a letra de `pick` (texto da alternativa). */
function check(content: string, pick: (n: number) => string) {
  const blocks = content.split(/QUESTÃO \d+\n/).slice(1);
  return {
    answers: blocks.map((b, i) => {
      const number = Number(/número (\d+)/.exec(b)![1]);
      const letter = [...b.matchAll(/^([A-E])\) (.*)$/gm)].find((m) => m[2] === pick(number))?.[1] ?? 'X';
      return { n: i + 1, work: 'conta', answer: letter, problem: null };
    }),
  };
}
const right = (n: number) => q(n).options[n % 5]!;

describe('ferramentas ENEM', () => {
  it('cria um pedido por área, confere tudo num pedido só e guarda no aparelho', async () => {
    const { repo } = await memoryRepo();
    const calls: string[] = [];
    const transport: AiTransport = async (_t, req) => {
      const c = req.messages[0]!.content;
      const isCheck = c.includes('QUESTÃO 1');
      calls.push(isCheck ? 'confere' : 'cria');
      return reply(isCheck ? check(c, right) : { questions: [q(1), q(2), q(3)] });
    };
    const steps: number[] = [];
    const m = await createEnemMock(repo, new AiRouter(repo, transport), ['matematica', 'humanas'], 2, (s) => steps.push(s));
    expect(calls).toEqual(['cria', 'cria', 'confere']);
    expect(m.questions.map((x) => x.area)).toEqual(['matematica', 'matematica', 'humanas', 'humanas']);
    expect(steps).toEqual([0, 1, 2, 3]);
    expect((await repo.getSetting<unknown[]>('enemMocks', [])).length).toBe(1);
  });

  it('gabarito errado não entra: a IA que confere acha outra resposta', async () => {
    const { repo } = await memoryRepo();
    const transport: AiTransport = async (_t, req) => {
      const c = req.messages[0]!.content;
      // A questão 2 veio com o gabarito errado: quem resolve do zero marca "cinco".
      return reply(c.includes('QUESTÃO 1') ? check(c, (n) => (n === 2 ? 'cinco' : right(n))) : { questions: [q(1), q(2), q(3)] });
    };
    const m = await createEnemMock(repo, new AiRouter(repo, transport), ['matematica'], 5, () => {});
    expect(m.questions.map((x) => x.topic)).toEqual(['T1', 'T3']);
  });

  it('sem conferência não tem simulado: nada é guardado', async () => {
    const { repo } = await memoryRepo();
    const transport: AiTransport = async (_t, req) => {
      if (req.messages[0]!.content.includes('QUESTÃO 1')) throw new Error('caiu');
      return reply({ questions: [q(1), q(2)] });
    };
    await expect(createEnemMock(repo, new AiRouter(repo, transport), ['matematica'], 2, () => {})).rejects.toThrow();
    expect((await repo.getSetting<unknown[]>('enemMocks', [])).length).toBe(0);
  });

  it('as 4 áreas cabem em 6 pedidos, e o simulado da IA segue fechado para os alunos', async () => {
    const { repo } = await memoryRepo();
    let calls = 0;
    let k = 0;
    const transport: AiTransport = async (_t, req) => {
      calls++;
      const c = req.messages[0]!.content;
      return reply(c.includes('QUESTÃO 1') ? check(c, right) : { questions: Array.from({ length: 6 }, () => q(++k)) });
    };
    const m = await createEnemMock(repo, new AiRouter(repo, transport), ENEM_AREAS.map((a) => a.id), 5, () => {});
    expect(m.questions).toHaveLength(20);
    expect(calls).toBe(6);
    expect(AI_MOCK_FOR_EVERYONE).toBe(false);
  });

  it('corrige a redação e guarda o histórico', async () => {
    const { repo } = await memoryRepo();
    const transport: AiTransport = async () => reply({ competencies: Array(5).fill({ score: 160, comment: 'c', improve: 'i' }), summary: 's', strengths: ['x'], zero_reason: null });
    const r = await gradeEssay(repo, new AiRouter(repo, transport), 'Tema', 'Texto');
    expect(r.grade.total).toBe(800);
    expect((await repo.getSetting<unknown[]>('enemEssays', [])).length).toBe(1);
  });

  it('nota e relatório do mês contam a questão em branco como erro e só o que terminou no mês', () => {
    const mk = (area: 'matematica' | 'natureza', answers: (number | null)[], finishedAt: string | null) =>
      ({ id: 'x', createdAt: '2026-12-01', areas: [area], questions: answers.map(() => ({ ...q(1), area }) as EnemQuestion), answers, finishedAt, timeMs: 0 }) as EnemMockRecord;
    const a = mk('matematica', [1, null, 0, 1], '2026-12-10T12:00:00');
    expect(enemScore(a)).toEqual({ right: 2, total: 4, pct: 50 });
    const r = summarizeEnem([a, mk('natureza', [0, 0], '2026-12-11T12:00:00'), mk('natureza', [1], '2026-11-11T12:00:00'), mk('natureza', [1], null)], '2026-12');
    expect(r).toMatchObject({ mocks: 2, answered: 6, right: 2 });
    expect(r.areas.map((x) => x.area)).toEqual(['natureza', 'matematica']);
  });
});
