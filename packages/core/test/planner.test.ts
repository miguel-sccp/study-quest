import { describe, expect, it } from 'vitest';
import { addDaysKey, buildStudyPlan, forecastCompletion, splitSessions, type PlanConfig, type PlanUnitInput } from '../src';

function units(n: number, opts: Partial<PlanUnitInput> = {}, lessonMin = 15): PlanUnitInput[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `u${i + 1}`, title: `Unidade ${i + 1}`, ord: i + 1,
    difficulty: ((i % 5) + 1) as 1 | 2 | 3 | 4 | 5, importance: (i % 2 ? 4 : 2) as 2 | 4,
    prerequisiteIds: [], mastery: 0,
    lessons: [
      { id: `u${i + 1}l1`, kind: 'lesson', title: 'L1', estMinutes: lessonMin },
      { id: `u${i + 1}l2`, kind: 'lesson', title: 'L2', estMinutes: lessonMin },
      { id: `u${i + 1}b`, kind: 'boss', title: 'Boss', estMinutes: 10 },
    ],
    ...opts,
  }));
}

const cfg = (over: Partial<PlanConfig> = {}): PlanConfig => ({
  startDate: '2026-03-02', endDate: addDaysKey('2026-03-02', 13), minutesPerDay: 60,
  weekdays: [0, 1, 2, 3, 4, 5, 6], sessionStyle: 'short', currentLevel: 'basic', target: 'proficient', ...over,
});

function allItems(p: ReturnType<typeof buildStudyPlan>) { return p.days.flatMap((d) => d.items.map((i) => ({ ...i, date: d.date }))); }

describe('study planner', () => {
  it('user example: 8 units, 14 days, 1h/day, exam goal → feasible, never over capacity', () => {
    const p = buildStudyPlan(units(8), cfg({ examDate: addDaysKey('2026-03-02', 14) }));
    expect(p.feasible).toBe(true);
    expect(p.days.length).toBe(14);
    for (const d of p.days) expect(d.plannedMinutes).toBeLessThanOrEqual(d.capacity);
    const items = allItems(p);
    // every lesson learned, every boss scheduled, reviews present, mock exam at the end
    for (const u of units(8)) {
      expect(items.some((i) => i.lessonId === `${u.id}l1` && i.kind === 'learn')).toBe(true);
      expect(items.some((i) => i.kind === 'boss' && i.unitId === u.id)).toBe(true);
    }
    expect(items.some((i) => i.kind === 'review')).toBe(true);
    const mock = items.find((i) => i.kind === 'mock_exam')!;
    expect(mock.date >= p.days.at(-3)!.date).toBe(true);
    // learning happens before the consolidation window
    const lastLearn = items.filter((i) => i.kind === 'learn').map((i) => i.date).sort().at(-1)!;
    expect(lastLearn < mock.date).toBe(true);
  });

  it('plano de 2 semanas tem 2 semanas, em qualquer dia que comece', () => {
    for (let d = 0; d < 7; d++) {
      const startDate = addDaysKey('2026-03-02', d);
      const p = buildStudyPlan(units(8), cfg({ startDate, endDate: addDaysKey(startDate, 13) }));
      expect(p.weeks.map((w) => w.weekStart), startDate).toEqual([startDate, addDaysKey(startDate, 7)]);
      expect(p.weeks.reduce((n, w) => n + w.plannedMinutes, 0)).toBe(p.days.reduce((n, x) => n + x.plannedMinutes, 0));
    }
  });

  it('respects pedagogical order (a unit is learned after its prerequisites)', () => {
    const us = units(3);
    us[0]!.prerequisiteIds = ['u3'];
    const items = allItems(buildStudyPlan(us, cfg()));
    const first = (u: string) => items.findIndex((i) => i.unitId === u && i.kind === 'learn');
    expect(first('u3')).toBeLessThan(first('u1'));
  });

  it('reviews come after the unit was learned (spaced)', () => {
    const items = allItems(buildStudyPlan(units(4), cfg()));
    for (const u of ['u1', 'u2']) {
      const learned = items.filter((i) => i.unitId === u && i.kind === 'learn').map((i) => i.date).sort().at(-1)!;
      const reviews = items.filter((i) => i.unitId === u && i.kind === 'review').map((i) => i.date);
      for (const r of reviews) expect(r > learned).toBe(true);
    }
  });

  it('harder units / weaker students need more time', () => {
    const easy = buildStudyPlan(units(4, { difficulty: 1 }), cfg());
    const hard = buildStudyPlan(units(4, { difficulty: 5 }), cfg());
    const novice = buildStudyPlan(units(4), cfg({ currentLevel: 'none' }));
    const advanced = buildStudyPlan(units(4), cfg({ currentLevel: 'advanced' }));
    expect(hard.requiredMinutes).toBeGreaterThan(easy.requiredMinutes);
    expect(novice.requiredMinutes).toBeGreaterThan(advanced.requiredMinutes);
  });

  it('only schedules on chosen weekdays (weekdays-only) and skips days off', () => {
    const p = buildStudyPlan(units(3), cfg({ weekdays: [1, 2, 3, 4, 5], daysOff: ['2026-03-04'] }));
    for (const d of p.days) {
      const wd = new Date(d.date + 'T12:00:00').getDay();
      expect(wd).not.toBe(0);
      expect(wd).not.toBe(6);
      expect(d.date).not.toBe('2026-03-04');
    }
  });

  it('an impossible goal is flagged, explained, compressed by importance, and never overloads days', () => {
    const p = buildStudyPlan(units(8, {}, 40), cfg({ endDate: addDaysKey('2026-03-02', 6), minutesPerDay: 30 }));
    expect(p.feasible).toBe(false);
    expect(p.messages.some((m) => m.code === 'infeasible')).toBe(true);
    expect(p.suggestions.find((s) => s.kind === 'more_minutes')?.minutesPerDay).toBeGreaterThan(30);
    expect(p.suggestions.some((s) => s.kind === 'later_deadline')).toBe(true);
    for (const d of p.days) expect(d.plannedMinutes).toBeLessThanOrEqual(d.capacity);
  });

  it('compression cuts low-importance units before important ones', () => {
    const p = buildStudyPlan(units(6, {}, 20), cfg({ endDate: addDaysKey('2026-03-02', 9), minutesPerDay: 45, target: 'mastery' }));
    if (p.compressedUnitIds.length) {
      const imp = (id: string) => units(6).find((u) => u.id === id)!.importance;
      expect(Math.min(...p.compressedUnitIds.map(imp))).toBe(2);
    }
  });

  it('re-planning skips completed lessons and adds reinforcement for struggling units', () => {
    const us = units(3);
    us[0]!.completedLessonIds = ['u1l1', 'u1l2'];
    us[0]!.mastery = 0.4;
    us[0]!.struggling = true;
    const p = buildStudyPlan(us, cfg());
    const items = allItems(p);
    expect(items.some((i) => i.lessonId === 'u1l1')).toBe(false);
    expect(items.some((i) => i.kind === 'reinforce' && i.unitId === 'u1')).toBe(true);
    expect(p.messages.some((m) => m.code === 'reinforcement_added')).toBe(true);
  });

  it('long lessons are split into parts with stable keys', () => {
    const p = buildStudyPlan(units(1, {}, 90), cfg({ minutesPerDay: 30, endDate: addDaysKey('2026-03-02', 20) }));
    const parts = allItems(p).filter((i) => i.lessonId === 'u1l1');
    expect(parts.length).toBeGreaterThan(1);
    expect(new Set(parts.map((x) => x.key)).size).toBe(parts.length);
    expect(parts.at(-1)!.part?.last).toBe(true);
  });

  it('no study days → explains', () => {
    const p = buildStudyPlan(units(1), cfg({ weekdays: [] }));
    expect(p.feasible).toBe(false);
    expect(p.messages[0]!.code).toBe('no_study_days');
  });

  it('sessions follow the preferred style', () => {
    expect(splitSessions(60, 'short')).toEqual([30, 30]);
    expect(splitSessions(50, 'short')).toEqual([25, 25]);
    expect(splitSessions(100, 'long')).toEqual([50, 50]);
    expect(splitSessions(55, 'long').reduce((a, b) => a + b)).toBe(55);
  });

  it('forecast uses real pace when there is history', () => {
    const f = forecastCompletion({
      today: '2026-03-10', remainingMinutes: 300, recentDailyMinutes: [30, 30, 30, 30, 30, 0, 0],
      cfg: { weekdays: [1, 2, 3, 4, 5], minutesPerDay: 60 },
    });
    expect(f.basedOn).toBe('history');
    expect(f.date! > '2026-03-18').toBe(true);
    const g = forecastCompletion({ today: '2026-03-10', remainingMinutes: 120, recentDailyMinutes: [], cfg: { weekdays: [0, 1, 2, 3, 4, 5, 6], minutesPerDay: 60 } });
    expect(g.basedOn).toBe('plan');
    expect(g.date).toBe('2026-03-12');
  });
});
