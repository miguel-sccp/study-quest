import { describe, expect, it } from 'vitest';
import { PracticeSession, StudyService, grade, type Question } from '../src';
import { memoryRepo, q, sampleTree } from './helpers';

describe('StudyService', () => {
  it('answering correctly raises mastery, schedules review and gives XP; repeating gives no XP', async () => {
    const { repo } = await memoryRepo();
    const tree = await sampleTree(repo);
    let now = new Date('2026-03-02T10:00:00');
    const study = new StudyService(repo, () => now);
    const q1 = tree.questions[0]!;
    const r1 = await study.answer(q1, { type: 'short_answer', text: 'Mitocôndria' }, { context: 'lesson', sessionId: null, timeMs: 5000, hintsUsed: 0, firstTry: true });
    expect(r1.result.correct).toBe(true);
    expect(r1.xpGained).toBeGreaterThan(0);
    expect(r1.masteryChanges[0]!.after).toBeGreaterThan(r1.masteryChanges[0]!.before);
    const st = (await repo.getConceptStates(['c1'])).get('c1')!;
    expect(st.dueAt).not.toBeNull();
    expect(st.distinctCorrect).toBe(1);
    now = new Date('2026-03-02T10:05:00');
    const r2 = await study.answer(q1, { type: 'short_answer', text: 'Mitocôndria' }, { context: 'lesson', sessionId: null, timeMs: 2000, hintsUsed: 0, firstTry: true });
    expect(r2.xpGained).toBe(0);
    expect((await repo.getConceptStates(['c1'])).get('c1')!.distinctCorrect).toBe(1);
  });

  it('lesson completion unlocks by performance and boss XP is given once', async () => {
    const { repo } = await memoryRepo();
    const tree = await sampleTree(repo);
    const study = new StudyService(repo);
    let view = (await study.trackView(tree.track.id))!;
    expect(view.statuses.get('l1')).toBe('available');
    expect(view.statuses.get('l2')).toBe('locked');
    const l1 = tree.lessons.find((l) => l.id === 'l1')!;
    const fail = await study.completeLesson(l1, 0.4);
    expect(fail.passed).toBe(false);
    expect(fail.xpGained).toBe(0);
    await study.completeLesson(l1, 0.75);
    // Passed, but not with a great score: the boss still needs mastery of c1.
    view = (await study.trackView(tree.track.id))!;
    expect(view.statuses.get('b1')).toBe('locked');
    await repo.saveAnswerOutcome({ attempt: { id: 'a', questionId: 'q1', sessionId: null, context: 'lesson', answer: { type: 'short_answer', text: 'x' }, correct: true, score: 1, timeMs: 1, hintsUsed: 0, createdAt: 'x' }, conceptStates: [{ conceptId: 'c1', mastery: 0.7, stability: 1, dueAt: null, lastReviewAt: null, reps: 1, lapses: 0, distinctCorrect: 2 }], xp: [] });
    view = (await study.trackView(tree.track.id))!;
    expect(view.statuses.get('b1')).toBe('available');
    const boss = tree.lessons.find((l) => l.id === 'b1')!;
    expect((await study.completeLesson(boss, 0.9)).xpGained).toBe(100);
    expect((await study.completeLesson(boss, 1)).xpGained).toBe(0);
    view = (await study.trackView(tree.track.id))!;
    expect(view.statuses.get('l2')).toBe('available');
  });

  it('achievements unlock once, from outcomes', async () => {
    const { repo } = await memoryRepo();
    const tree = await sampleTree(repo);
    const study = new StudyService(repo);
    expect(await study.checkAchievements(30)).toEqual([]);
    const [l1, boss] = tree.lessons;
    await study.completeLesson(l1!, 0.9);
    await study.completeLesson(boss!, 0.9);
    const fresh = (await study.checkAchievements(30)).map((a) => a.key);
    expect(fresh).toEqual(['first_lesson', 'first_boss', 'unit_cleared']);
    expect(await study.checkAchievements(30)).toEqual([]);
    const stats = await study.achievementStats(30);
    expect(stats.tracksCompleted).toBe(0);
    expect(stats.unitsCleared).toBe(1);
  });

  it('review queue returns due concepts using the least recently seen item', async () => {
    const { repo } = await memoryRepo();
    const tree = await sampleTree(repo);
    let now = new Date('2026-03-02T10:00:00');
    const study = new StudyService(repo, () => now);
    await study.answer(tree.questions[0]!, { type: 'short_answer', text: 'mitocondria' }, { context: 'lesson', sessionId: null, timeMs: 1, hintsUsed: 0, firstTry: true });
    expect((await study.reviewQueue()).questions.length).toBe(0);
    now = new Date('2026-03-10T10:00:00');
    const rq = await study.reviewQueue();
    expect(rq.dueConcepts).toBe(1);
    expect(rq.questions[0]!.id).toBe('q2'); // q1 was seen, q2 never
  });

  it('stats: streak and daily goal from active study time', async () => {
    const { repo } = await memoryRepo();
    const now = new Date('2026-03-04T20:00:00');
    const study = new StudyService(repo, () => now);
    for (const d of ['2026-03-02', '2026-03-03', '2026-03-04']) {
      await repo.db.execute('INSERT INTO study_session (id, started_at, active_ms) VALUES (?,?,?)', [d, new Date(d + 'T10:00:00').toISOString(), 31 * 60_000]);
    }
    const s = await study.stats(30);
    expect(s.streak).toBe(3);
    expect(s.goalMetToday).toBe(true);
    expect(await study.checkDailyGoal(30)).toBe(30);
    expect(await study.checkDailyGoal(30)).toBe(0);
  });
});

describe('PracticeSession', () => {
  const mk = (id: string, c: string, d: number, group: string | null = null): Question => q({ id, unitId: 'u', conceptIds: [c], difficulty: d as 1, variantGroup: group, accepted: [id] });
  it('after an error the concept returns later through a different question', () => {
    const pool = [mk('a1', 'A', 1, 'gA'), mk('a2', 'A', 2, 'gA'), mk('b1', 'B', 2), mk('c1', 'C', 3), mk('d1', 'D', 3)];
    const s = new PracticeSession(pool, new Map(), { goal: 4, seed: 1 });
    const seq: string[] = [];
    let first = true;
    for (let guard = 0; guard < 20 && !s.done; guard++) {
      const x = s.next()!;
      seq.push(x.id);
      const wrong = first && x.conceptIds[0] === 'A';
      if (wrong) first = false;
      s.record(x, grade(x, { type: 'short_answer', text: wrong ? 'nope' : x.id }));
    }
    const firstA = seq.findIndex((id) => id.startsWith('a'));
    const retryA = seq.findIndex((id, i) => i > firstA && id.startsWith('a'));
    expect(retryA).toBeGreaterThan(firstA + 1); // not immediately
    expect(seq[retryA]).not.toBe(seq[firstA]); // different item
    expect(s.score).toBeGreaterThan(0.6);
    expect(s.score).toBeLessThan(1);
  });
  it('ends after the goal when everything is right', () => {
    const pool = [mk('a', 'A', 1), mk('b', 'B', 1), mk('c', 'C', 1)];
    const s = new PracticeSession(pool, new Map(), { goal: 3, seed: 2 });
    let n = 0;
    while (!s.done && n < 10) { const x = s.next()!; s.record(x, grade(x, { type: 'short_answer', text: x.id })); n++; }
    expect(n).toBe(3);
    expect(s.score).toBe(1);
  });
  it('with a single question, a wrong answer is retried (same item) after the rest', () => {
    const s = new PracticeSession([mk('a', 'A', 1)], new Map(), { goal: 1, seed: 3 });
    const x = s.next()!;
    s.record(x, grade(x, { type: 'short_answer', text: 'no' }));
    expect(s.done).toBe(false);
    const y = s.next()!;
    expect(y.id).toBe('a');
    s.record(y, grade(y, { type: 'short_answer', text: 'a' }));
    expect(s.done).toBe(true);
    expect(s.score).toBe(0.5);
  });
});

describe('revisão dos erros', () => {
  it('questão errada volta depois de 1 dia e sai da fila quando acerta', async () => {
    const { repo } = await memoryRepo();
    const tree = await sampleTree(repo);
    let now = new Date('2026-03-02T10:00:00');
    const study = new StudyService(repo, () => now);
    const q1 = tree.questions[0]!;
    const opts = { context: 'lesson' as const, sessionId: null, timeMs: 1000, hintsUsed: 0, firstTry: true };
    await study.answer(q1, { type: 'short_answer', text: 'errado' }, opts);
    expect((await study.mistakesQueue()).due).toBe(0); // ainda não passou 1 dia
    expect((await study.mistakesQueue()).waiting).toBe(1);
    now = new Date('2026-03-03T10:30:00');
    const r = await study.mistakesQueue();
    expect(r.questions.map((x) => x.id)).toEqual([q1.id]);
    await study.answer(q1, { type: 'short_answer', text: 'mitocôndria' }, { ...opts, firstTry: false });
    now = new Date('2026-03-10T10:00:00');
    expect((await study.mistakesQueue()).due).toBe(0);
  });
  it('quanto mais erra em seguida, mais espera (até 7 dias)', async () => {
    const { mistakeDelayDays } = await import('../src');
    expect([1, 2, 3, 4, 5].map(mistakeDelayDays)).toEqual([1, 2, 4, 7, 7]);
  });
});
