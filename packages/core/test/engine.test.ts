import { describe, expect, it } from 'vitest';
import {
  computeLessonStatuses, computeStreak, computeFireStreak, initialConceptState, dailyXpGoal, levelFromXp, reachedTarget, retrievability,
  scheduleReview, updateMastery, xpForAnswer, type Lesson, type LessonProgress, type Unit,
} from '../src';

describe('mastery (BKT)', () => {
  it('a correct typed answer is stronger evidence than a correct true/false', () => {
    const typed = updateMastery(0.3, { questionType: 'short_answer', score: 1, familiarItem: false, hintsUsed: 0 });
    const tf = updateMastery(0.3, { questionType: 'true_false', score: 1, familiarItem: false, hintsUsed: 0 });
    expect(typed).toBeGreaterThan(tf);
  });
  it('answering a familiar item correctly barely moves mastery (familiarity ≠ mastery)', () => {
    const fresh = updateMastery(0.5, { questionType: 'multiple_choice', score: 1, familiarItem: false, hintsUsed: 0 });
    const familiar = updateMastery(0.5, { questionType: 'multiple_choice', score: 1, familiarItem: true, hintsUsed: 0 });
    expect(fresh - 0.5).toBeGreaterThan(2 * (familiar - 0.5));
  });
  it('hints reduce the evidence and wrong answers reduce mastery', () => {
    const noHint = updateMastery(0.4, { questionType: 'numeric', score: 1, familiarItem: false, hintsUsed: 0 });
    const hint = updateMastery(0.4, { questionType: 'numeric', score: 1, familiarItem: false, hintsUsed: 2 });
    expect(noHint).toBeGreaterThan(hint);
    expect(updateMastery(0.8, { questionType: 'numeric', score: 0, familiarItem: false, hintsUsed: 0 })).toBeLessThan(0.8);
  });
  it('repeating one memorized item never reaches mastery', () => {
    let s = initialConceptState('c');
    for (let i = 0; i < 20; i++)
      s = { ...s, mastery: updateMastery(s.mastery, { questionType: 'multiple_choice', score: 1, familiarItem: i > 0, hintsUsed: 0 }), distinctCorrect: 1 };
    expect(reachedTarget(s, 'mastery')).toBe(false);
  });
  it('several distinct correct answers reach proficiency', () => {
    let s = initialConceptState('c');
    for (let i = 0; i < 6; i++)
      s = { ...s, mastery: updateMastery(s.mastery, { questionType: 'short_answer', score: 1, familiarItem: false, hintsUsed: 0 }), distinctCorrect: i + 1 };
    expect(reachedTarget(s, 'proficient')).toBe(true);
  });
});

describe('spaced repetition', () => {
  const t0 = new Date('2026-01-10T12:00:00');
  it('intervals grow with successful reviews and shrink after a lapse', () => {
    let s = scheduleReview(initialConceptState('c'), { score: 1, hintsUsed: 0, at: t0 });
    const first = s.stability;
    let at = new Date(s.dueAt!);
    s = scheduleReview(s, { score: 1, hintsUsed: 0, at });
    expect(s.stability).toBeGreaterThan(first * 1.5);
    const before = s.stability;
    at = new Date(s.dueAt!);
    s = scheduleReview(s, { score: 0, hintsUsed: 0, at });
    expect(s.stability).toBeLessThan(before);
    expect(s.lapses).toBe(1);
  });
  it('same-day cramming does not inflate stability', () => {
    const s1 = scheduleReview(initialConceptState('c'), { score: 1, hintsUsed: 0, at: t0 });
    const s2 = scheduleReview(s1, { score: 1, hintsUsed: 0, at: new Date(t0.getTime() + 3600_000) });
    expect(s2.stability).toBe(s1.stability);
  });
  it('retrievability is 0.9 at t = S', () => {
    expect(retrievability(5, 5)).toBeCloseTo(0.9, 5);
  });
});

describe('xp & streak', () => {
  it('no XP for wrong or recently-solved answers', () => {
    expect(xpForAnswer({ correct: false, difficulty: 3, firstTry: true, hintsUsed: 0, recentlySolved: false })).toEqual([]);
    expect(xpForAnswer({ correct: true, difficulty: 3, firstTry: true, hintsUsed: 0, recentlySolved: true })).toEqual([]);
    const xp = xpForAnswer({ correct: true, difficulty: 5, firstTry: true, hintsUsed: 0, recentlySolved: false });
    expect(xp.reduce((s, e) => s + e.amount, 0)).toBeGreaterThan(10);
  });
  it('levels', () => {
    expect(levelFromXp(0).level).toBe(1);
    expect(levelFromXp(100).level).toBe(2);
    expect(levelFromXp(299).level).toBe(2);
    expect(levelFromXp(300).level).toBe(3);
  });
  it('streak counts consecutive goal days and skips rest days', () => {
    const days = new Set(['2026-03-02', '2026-03-03', '2026-03-04']); // Mon..Wed
    expect(computeStreak(days, '2026-03-04')).toBe(3);
    expect(computeStreak(days, '2026-03-05')).toBe(3); // today not done yet
    expect(computeStreak(days, '2026-03-06')).toBe(0);
    // Friday & weekend rest: goal Thu, Mon → streak continues
    const d2 = new Set(['2026-03-05', '2026-03-09']);
    expect(computeStreak(d2, '2026-03-09', new Set([5, 6, 0]))).toBe(2);
  });
});

describe('progression', () => {
  const unit = (id: string, ord: number): Unit => ({ id, trackId: 't', ord, title: id, summary: '', difficulty: 3, importance: 3, estMinutes: 30, prerequisiteIds: [], sourceRefs: [] });
  const lesson = (id: string, unitId: string, ord: number, kind: Lesson['kind'] = 'lesson', conceptIds: string[] = []): Lesson => ({ id, unitId, ord, kind, title: id, sections: [], conceptIds, estMinutes: 10, status: 'ready', origin: 'manual' });
  const done = (id: string, score: number): [string, LessonProgress] => [id, { lessonId: id, status: 'completed', bestScore: score, attempts: 1, completedAt: 'x' }];
  const units = [
    { unit: unit('u1', 1), lessons: [lesson('a', 'u1', 1, 'lesson', ['c1']), lesson('b', 'u1', 2, 'lesson', ['c1']), lesson('boss1', 'u1', 3, 'boss')] },
    { unit: unit('u2', 2), lessons: [lesson('c', 'u2', 1)] },
  ];
  it('first lesson open, rest locked', () => {
    const s = computeLessonStatuses(units, new Map(), new Map());
    expect([s.get('a'), s.get('b'), s.get('boss1'), s.get('c')]).toEqual(['available', 'locked', 'locked', 'locked']);
  });
  it('a low score does not unlock the next lesson', () => {
    const s = computeLessonStatuses(units, new Map([done('a', 0.5)]), new Map());
    expect(s.get('b')).toBe('locked');
  });
  it('boss requires mastery (or a great score), next unit requires boss', () => {
    const p = new Map([done('a', 0.75), done('b', 0.75)]);
    const weak = new Map([['c1', { ...base(), mastery: 0.3 }]]);
    expect(computeLessonStatuses(units, p, weak).get('boss1')).toBe('locked');
    const strong = new Map([['c1', { ...base(), mastery: 0.7 }]]);
    expect(computeLessonStatuses(units, p, strong).get('boss1')).toBe('available');
    p.set(...done('boss1', 0.85));
    expect(computeLessonStatuses(units, p, strong).get('c')).toBe('available');
  });
  function base() { return { conceptId: 'c1', mastery: 0, stability: 0, dueAt: null, lastReviewAt: null, reps: 0, lapses: 0, distinctCorrect: 0 }; }
});

describe('ofensiva (foguinho)', () => {
  const set = (...d: string[]) => new Set(d);
  it('conta dias de estudo seguidos e aguenta até 2 dias sem estudar', () => {
    // 1, 2, (3 e 4 sem estudo), 5 → continua: 3 dias de estudo
    expect(computeFireStreak(set('2026-03-01', '2026-03-02', '2026-03-05'), '2026-03-05').count).toBe(3);
  });
  it('zera no 3º dia seguido sem estudo', () => {
    expect(computeFireStreak(set('2026-03-01', '2026-03-02', '2026-03-06'), '2026-03-06').count).toBe(1);
    expect(computeFireStreak(set('2026-03-01'), '2026-03-05').count).toBe(0);
  });
  it('hoje sem estudar ainda não perde, e diz quantos dias faltam', () => {
    const r = computeFireStreak(set('2026-03-01', '2026-03-02'), '2026-03-03');
    expect(r.count).toBe(2);
    expect(r.daysLeft).toBe(2);
    const r2 = computeFireStreak(set('2026-03-01', '2026-03-02'), '2026-03-04');
    expect(r2.count).toBe(2);
    expect(r2.daysLeft).toBe(1);
  });
  it('dia de descanso não conta como falta', () => {
    // 2026-03-01 é domingo; descanso aos domingos
    expect(computeFireStreak(set('2026-02-26', '2026-02-27', '2026-03-02'), '2026-03-02', new Set([0])).count).toBe(3);
  });
  it('sem estudo nenhum: zero', () => {
    expect(computeFireStreak(new Set(), '2026-03-02').count).toBe(0);
  });
});

describe('meta de XP do dia', () => {
  it('sai da meta de minutos e fica entre 50 e 300', () => {
    expect(dailyXpGoal(30)).toBe(100);
    expect(dailyXpGoal(60)).toBe(200);
    expect(dailyXpGoal(10)).toBe(50);
    expect(dailyXpGoal(240)).toBe(300);
    expect(dailyXpGoal(0)).toBe(100);
  });
});
