import { describe, expect, it } from 'vitest';
import { AiRouter, type AiTransport } from '@sq/core';
import { memoryRepo } from '../../../../packages/core/test/helpers';
import { createEnemMock, gradeEssay } from './enem';

const q = (n: number) => ({ topic: `T${n}`, text: `Texto-base da questão número ${n}, com comando claro.`, options: ['um', 'dois', 'três', 'quatro', 'cinco'], correct: n % 5, explanation: 'porque sim' });

describe('ferramentas ENEM', () => {
  it('cria simulado com um pedido por área e guarda no aparelho', async () => {
    const { repo } = await memoryRepo();
    const calls: string[] = [];
    const transport: AiTransport = async (_t, req) => {
      calls.push(req.messages[0]!.content.split('\n')[0]!);
      return { text: JSON.stringify({ questions: [q(1), q(2), q(3)] }), tokensIn: 1, tokensOut: 1, model: 'm' };
    };
    const steps: number[] = [];
    const m = await createEnemMock(repo, new AiRouter(repo, transport), ['matematica', 'humanas'], 2, (s) => steps.push(s));
    expect(calls).toHaveLength(2);
    expect(m.questions).toHaveLength(4);
    expect(m.questions.map((x) => x.area)).toEqual(['matematica', 'matematica', 'humanas', 'humanas']);
    expect(steps).toEqual([0, 1, 2]);
    expect((await repo.getSetting<unknown[]>('enemMocks', [])).length).toBe(1);
  });
  it('corrige a redação e guarda o histórico', async () => {
    const { repo } = await memoryRepo();
    const transport: AiTransport = async () => ({ text: JSON.stringify({ competencies: Array(5).fill({ score: 160, comment: 'c', improve: 'i' }), summary: 's', strengths: ['x'], zero_reason: null }), tokensIn: 1, tokensOut: 1, model: 'm' });
    const r = await gradeEssay(repo, new AiRouter(repo, transport), 'Tema', 'Texto');
    expect(r.grade.total).toBe(800);
    expect((await repo.getSetting<unknown[]>('enemEssays', [])).length).toBe(1);
  });
});
