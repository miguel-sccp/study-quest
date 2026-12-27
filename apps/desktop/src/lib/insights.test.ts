import { describe, expect, it } from 'vitest';
import { StudyService, studiedDays } from '@sq/core';
import { memoryRepo, sampleTree } from '../../../../packages/core/test/helpers';
import { computeInsights } from './insights';

describe('computeInsights', () => {
  it('soma tempo por dia, acerto por trilha e conceitos', async () => {
    const { repo } = await memoryRepo();
    const tree = await sampleTree(repo);
    const now = new Date();
    const s = await repo.startSession(tree.track.id, null);
    await repo.updateSession(s.id, 25 * 60000, true);
    const q = tree.questions[0]!;
    const at = (i: number, correct: boolean) => ({ id: `a${i}`, questionId: q.id, sessionId: null, context: 'lesson' as const, answer: { type: 'short_answer' as const, text: 'x' }, correct, score: correct ? 1 : 0, timeMs: 1, hintsUsed: 0, createdAt: now.toISOString() });
    for (let i = 0; i < 6; i++) await repo.saveAnswerOutcome({ attempt: at(i, i < 2), conceptStates: [], xp: [] });
    await repo.saveAnswerOutcome({ attempt: at(9, true), conceptStates: [{ conceptId: 'c1', mastery: 0.9, stability: 1, dueAt: new Date(0).toISOString(), lastReviewAt: null, reps: 1, lapses: 0, distinctCorrect: 2 }], xp: [] });

    const d = await computeInsights(repo, now);
    expect(d.days).toHaveLength(30);
    expect(d.days.at(-1)!.minutes).toBe(25);
    expect(d.totalMinutes).toBe(25);
    expect(d.activeDays).toBe(1);
    expect(d.answered).toBe(7);
    expect(d.tracks[0]).toMatchObject({ trackId: tree.track.id, answered: 7, correct: 3 });
    expect(d.weakest?.trackId).toBe(tree.track.id);
    expect(d.concepts).toMatchObject({ mastered: 1, due: 1 });
  });

  it('dias com estudo: a mesma conta em todas as telas (menos de 1 minuto não é dia de estudo)', async () => {
    const { repo } = await memoryRepo();
    const tree = await sampleTree(repo);
    const s = await repo.startSession(tree.track.id, null);
    await repo.updateSession(s.id, 40_000, true);
    const now = new Date();
    expect((await computeInsights(repo, now)).activeDays).toBe(0);
    expect(studiedDays((await new StudyService(repo).stats(30)).minutesByDay).size).toBe(0);
    await repo.updateSession(s.id, 60_000, true);
    expect((await computeInsights(repo, now)).activeDays).toBe(1);
    expect(studiedDays((await new StudyService(repo).stats(30)).minutesByDay).size).toBe(1);
  });
});
