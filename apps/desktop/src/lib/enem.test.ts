import { describe, expect, it } from 'vitest';
import { AiError, AiRouter, ENEM_AREAS, type AiTransport, type EnemQuestion } from '@sq/core';
import { memoryRepo } from '../../../../packages/core/test/helpers';
import { completeEnemMock, createEnemMock, enemScore, gradeEssay, missingInMock, type EnemMockRecord } from './enem';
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

  it('as 4 áreas cabem em 6 pedidos', async () => {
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
  });

  it('N4: conferência que falha é refeita em duas metades, e o simulado vem inteiro', async () => {
    const { repo } = await memoryRepo();
    let k = 0;
    const sizes: number[] = [];
    const transport: AiTransport = async (_t, req) => {
      const c = req.messages[0]!.content;
      if (!c.includes('QUESTÃO 1')) return reply({ questions: Array.from({ length: 6 }, () => q(++k)) });
      sizes.push(c.split(/QUESTÃO \d+\n/).length - 1);
      // O segundo bloco (Natureza e Matemática) volta cortado no meio, como no teste do conselho.
      return sizes.length === 2 ? { text: '{"answers": [', tokensIn: 1, tokensOut: 1, model: 'm' } : reply(check(c, right));
    };
    const m = await createEnemMock(repo, new AiRouter(repo, transport), ENEM_AREAS.map((a) => a.id), 5, () => {});
    expect(sizes).toEqual([12, 12, 6, 6]);
    expect(m.questions).toHaveLength(20);
    expect(missingInMock(m)).toEqual([]);
  });

  it('N4: se mesmo assim faltar, diz quanto falta por área e completa no mesmo simulado', async () => {
    const { repo } = await memoryRepo();
    let k = 0;
    let broken = true;
    let created = 0;
    const transport: AiTransport = async (_t, req) => {
      const c = req.messages[0]!.content;
      if (c.includes('QUESTÃO 1')) return reply(check(c, right));
      if (broken && c.includes('ÁREA: Matemática')) throw new AiError('server', 'instável');
      created++;
      return reply({ questions: Array.from({ length: 6 }, () => q(++k)) });
    };
    const router = new AiRouter(repo, transport);
    const m = await createEnemMock(repo, router, ['matematica', 'humanas'], 5, () => {});
    expect(missingInMock(m)).toEqual([{ area: 'matematica', missing: 5 }]);
    broken = false;
    created = 0;
    const full = await completeEnemMock(repo, router, m, () => {});
    expect(created).toBe(1);
    expect(full.id).toBe(m.id);
    expect(full.questions.map((x) => x.area)).toEqual([...Array(5).fill('matematica'), ...Array(5).fill('humanas')]);
    expect(full.answers).toEqual(Array(10).fill(null));
    expect(missingInMock(full)).toEqual([]);
    expect((await repo.getSetting<unknown[]>('enemMocks', [])).length).toBe(1);
    // Depois da primeira resposta não muda mais; prova real e simulado antigo não avisam.
    const started = { ...m, answers: m.answers.map((x, i) => (i === 0 ? 1 : x)) };
    expect(await completeEnemMock(repo, router, started, () => {})).toBe(started);
    expect(missingInMock({ ...m, kind: 'real' })).toEqual([]);
    expect(missingInMock({ ...m, perArea: undefined })).toEqual([]);
  });

  it('N4: sem cota, para na hora em vez de gastar mais pedidos', async () => {
    const { repo } = await memoryRepo();
    let calls = 0;
    const transport: AiTransport = async (_t, req) => {
      calls++;
      if (req.messages[0]!.content.includes('QUESTÃO 1')) throw new AiError('quota', 'limite');
      return reply({ questions: [q(1), q(2)] });
    };
    await expect(createEnemMock(repo, new AiRouter(repo, transport), ['matematica'], 2, () => {})).rejects.toThrow('limite');
    expect(calls).toBe(2);
  });

  describe('N3: redação que tirou 0 e depois 480', () => {
    const essay = Array(4).fill(Array(44).fill('palavra').join(' ')).join('\n\n');
    const answer = (score: number, zero_reason: string | null) => ({ competencies: Array(5).fill({ score, comment: 'c', improve: 'i' }), summary: 's', strengths: [], zero_reason });
    const run = async (answers: unknown[]) => {
      const { repo } = await memoryRepo();
      let n = 0;
      const transport: AiTransport = async () => reply(answers[n++]);
      const r = await gradeEssay(repo, new AiRouter(repo, transport), 'Cinema', essay).catch((e: Error) => e);
      return { r, calls: n, saved: (await repo.getSetting<{ grade: { total: number } }[]>('enemEssays', [])).map((e) => e.grade.total) };
    };
    it('zero por linhas não vale: corrige de novo', async () => {
      expect(await run([answer(0, 'menos de 7 linhas'), answer(80, null)])).toMatchObject({ calls: 2, saved: [400] });
    });
    it('zero só fica quando as duas correções concordam', async () => {
      expect(await run([answer(0, 'Fuga ao tema.'), answer(120, null)])).toMatchObject({ calls: 2, saved: [600] });
      expect(await run([answer(0, 'Fuga ao tema.'), answer(0, 'Fuga ao tema.')])).toMatchObject({ calls: 2, saved: [0] });
    });
    it('sem correção confiável, nada é guardado e a semana não é gasta', async () => {
      const x = await run([answer(0, 'menos de 7 linhas'), answer(0, 'menos de 7 linhas')]);
      expect(x.r).toBeInstanceOf(Error);
      expect(x.saved).toEqual([]);
    });
    it('nota normal continua com um pedido só', async () => {
      expect(await run([answer(160, null)])).toMatchObject({ calls: 1, saved: [800] });
    });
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
