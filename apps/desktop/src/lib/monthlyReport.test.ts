import { describe, expect, it } from 'vitest';
import { computeMonthlyReport, monthKey, summarize } from './monthlyReport';
import type { Repo } from '@sq/core';

describe('relatório do mês', () => {
  it('ordena da matéria com mais erros para a com menos', () => {
    const r = summarize([
      { subject: 'Matemática', correct: false }, { subject: 'Matemática', correct: false }, { subject: 'Matemática', correct: true },
      { subject: 'Biologia', correct: false }, { subject: 'Biologia', correct: true },
      { subject: 'História', correct: true },
    ]);
    expect(r.map((x) => x.subject)).toEqual(['Matemática', 'Biologia', 'História']);
    expect(r[0]).toMatchObject({ answered: 3, wrong: 2 });
  });
  it('empate em erros: fica na frente a de pior acerto', () => {
    const r = summarize([
      { subject: 'A', correct: false }, { subject: 'A', correct: true }, { subject: 'A', correct: true },
      { subject: 'B', correct: false },
    ]);
    expect(r[0]!.subject).toBe('B');
  });
  it('chave do mês', () => {
    expect(monthKey(new Date(2026, 11, 20))).toBe('2026-12');
  });
});

describe('computeMonthlyReport: só as trilhas da turma', () => {
  const fake = () => {
    const calls: { sql: string; params: unknown[] }[] = [];
    const repo = { db: { select: async (sql: string, params: unknown[]) => { calls.push({ sql, params }); return []; } }, getSetting: async <T,>(_k: string, d: T) => d } as unknown as Repo;
    return { repo, calls };
  };
  it('sem filtro, conta todas as trilhas (relatório do próprio aluno)', async () => {
    const { repo, calls } = fake();
    await computeMonthlyReport(repo, new Date(2026, 11, 30));
    expect(calls[0]!.sql).not.toContain('t.id IN');
    expect(calls[0]!.params).toHaveLength(1);
  });
  it('com as trilhas da turma, filtra por elas', async () => {
    const { repo, calls } = fake();
    await computeMonthlyReport(repo, new Date(2026, 11, 30), ['trk_a', 'trk_b']);
    expect(calls[0]!.sql).toContain('t.id IN (?,?)');
    expect(calls[0]!.params.slice(1)).toEqual(['trk_a', 'trk_b']);
  });
  it('turma sem trilha: nenhuma matéria vai para o professor', async () => {
    const { repo, calls } = fake();
    const r = await computeMonthlyReport(repo, new Date(2026, 11, 30), []);
    expect(calls[0]!.sql).toContain("t.id IN ('')");
    expect(r.subjects).toEqual([]);
  });
});
