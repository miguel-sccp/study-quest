import { describe, expect, it } from 'vitest';
import type { LessonProgress, LessonProgressStatus, UnitView } from '@sq/core';
import { computeLessonStatuses } from '@sq/core';
import { END, heldByAverage, layoutPath, pathEdges, unitDone, waitingLesson } from './trackPath';

const unit = (id: string, ord: number, n: number) => ({
  unit: { id, ord, prerequisiteIds: [], title: id },
  lessons: Array.from({ length: n + 1 }, (_, i) => ({ id: `${id}${i + 1}`, ord: i + 1, kind: i === n ? 'boss' : 'lesson', conceptIds: ['c'] })),
}) as unknown as UnitView;
const units = [unit('a', 1, 3), unit('b', 2, 4)];
const run = (scores: Record<string, number>) => {
  const progress = new Map(Object.entries(scores).map(([id, bestScore]) => {
    const pass = id === 'a4' || id === 'b5' ? 0.8 : 0.7;
    return [id, { status: bestScore >= pass ? 'completed' : 'available', bestScore } as unknown as LessonProgress];
  }));
  const statuses: Map<string, LessonProgressStatus> = computeLessonStatuses(units, progress, new Map());
  return { progress, statuses, target: waitingLesson(units, statuses, progress) };
};
const steps = (u: UnitView) => u.lessons.map((l) => ({ id: l.id, boss: l.kind === 'boss' }));

describe('onde o Otto espera', () => {
  it('na primeira etapa que dá para fazer', () => {
    expect(run({}).target).toBe('a1');
    expect(run({ a1: 1 }).target).toBe('a2');
    expect(run({ a1: 1, a2: 0.5 }).target).toBe('a2');
    expect(run({ a1: 1, a2: 1, a3: 1 }).target).toBe('a4');
    expect(run({ a1: 1, a2: 1, a3: 1, a4: 0.9 }).target).toBe('b1');
  });

  it('com a média baixa, na lição de nota menor, para refazer e abrir o desafio', () => {
    const r = run({ a1: 0.8, a2: 0.7, a3: 0.75 });
    expect(r.statuses.get('a4')).toBe('locked');
    expect(r.target).toBe('a2');
    expect(heldByAverage(units[0]!, r.statuses)).toBe(true);
    expect(heldByAverage(units[1]!, r.statuses)).toBe(false);
  });

  it('com tudo feito, no fim; sem etapa nenhuma, em lugar nenhum', () => {
    const all = Object.fromEntries(units.flatMap((u) => u.lessons.map((l) => [l.id, 1])));
    const r = run(all);
    expect(r.target).toBe(END);
    expect(unitDone(units[0]!, r.statuses)).toBe(true);
    expect(waitingLesson([], new Map(), new Map())).toBe('');
  });
});

describe('o caminho', () => {
  it.each([320, 390, 699, 700, 1024])('cabe na tela e liga todas as etapas, com %i de largura', (width) => {
    const l = layoutPath(units.map(steps), width, 'a2');
    expect(l.nodes.map((n) => n.id)).toEqual(['a1', 'a2', 'a3', 'a4', 'b1', 'b2', 'b3', 'b4', 'b5', END]);
    for (const n of l.nodes) { expect(n.x - n.r).toBeGreaterThanOrEqual(0); expect(n.x + n.r).toBeLessThanOrEqual(width); expect(n.y).toBeLessThan(l.height); }
    const edges = pathEdges(l, false);
    expect(edges).toHaveLength(l.nodes.length - 1);
    edges.forEach((e, i) => {
      const a = l.nodes[i]!, b = l.nodes[i + 1]!;
      const [p, q] = [e.at(0), e.at(e.length)];
      expect([p.x, p.y, q.x, q.y].map(Math.round)).toEqual([a.x, a.y, b.x, b.y].map(Math.round));
      for (const m of e.marks) { expect(m.x).toBeGreaterThanOrEqual(0); expect(m.x).toBeLessThanOrEqual(width); }
    });
  });

  it('celular alterna os lados; tela larga põe três por linha, uma para cada lado', () => {
    const small = layoutPath([steps(units[1]!)], 390, '').nodes.slice(0, 3);
    expect(small.map((n) => n.side)).toEqual([0, 1, 0]);
    const wide = layoutPath([steps(units[1]!)], 1000, '').nodes;
    expect(wide[0]!.y).toBe(wide[2]!.y);
    expect(wide[3]!.y).toBeGreaterThan(wide[2]!.y);
    expect(wide[3]!.x).toBe(wide[2]!.x);
    expect(wide[4]!.x).toBeLessThan(wide[3]!.x);
  });

  it('unidade dobrada ocupa só a faixa, e o caminho sai de baixo dela', () => {
    const l = layoutPath([null, steps(units[1]!)], 390, 'b1');
    expect(l.nodes[0]!.id).toBe('b1');
    expect(l.bands[1]!.y).toBe(l.bands[0]!.h);
    const [first] = pathEdges(l, true);
    expect(first!.from).toBeNull();
    expect(first!.at(0).y).toBe(l.bands[1]!.y + l.bands[1]!.h);
  });
});
