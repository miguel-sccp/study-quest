import { describe, expect, it } from 'vitest';
import { StudyService, checkPackage, localizePackage, packTrack, sharedPrefix } from '../src';
import { memoryRepo, sampleTree } from './helpers';

describe('class tracks', () => {
  it('a published track downloads next to the author copy without id collisions', async () => {
    const { repo } = await memoryRepo();
    const own = await sampleTree(repo);
    const pkg = checkPackage(JSON.parse(JSON.stringify(packTrack(own))));
    const subj = await repo.createSubject('Turma A', '#000');
    const tree = localizePackage(pkg, { prefix: sharedPrefix('remote-1'), subjectId: subj.id, createdAt: 'x' });
    await repo.saveClassTrack(tree, { trackId: tree.track.id, remoteId: 'remote-1', classId: 'k1', className: 'Turma A', version: 1, syncedAt: 'x' });
    expect((await repo.listTracks()).length).toBe(2);
    const back = await repo.getTrackTree(tree.track.id);
    expect(back!.questions.length).toBe(3);
    expect(back!.questions.every((q) => q.id.startsWith('cls_remote1_'))).toBe(true);
    expect(back!.lessons[0]!.conceptIds[0]).toBe('cls_remote1_c1');
    expect((await repo.listClassTracks())[0]!.className).toBe('Turma A');
  });

  it('downloading an update keeps the student progress and drops removed lessons', async () => {
    const { repo: author } = await memoryRepo();
    const own = await sampleTree(author);
    const { repo } = await memoryRepo();
    const subj = await repo.createSubject('Turma', '#000');
    const opts = { prefix: sharedPrefix('r'), subjectId: subj.id, createdAt: 'x' };
    const v1 = localizePackage(packTrack(own), opts);
    const link = { trackId: v1.track.id, remoteId: 'r', classId: 'k', className: 'Turma', version: 1, syncedAt: 'x' };
    await repo.saveClassTrack(v1, link);
    const study = new StudyService(repo);
    const q1 = v1.questions.find((q) => q.id.endsWith('q1'))!;
    await study.answer(q1, { type: 'short_answer', text: 'mitocondria' }, { context: 'lesson', sessionId: null, timeMs: 1000, hintsUsed: 0, firstTry: true });
    expect((await repo.getAttemptsForQuestions([q1.id])).length).toBe(1);

    // Teacher edits: renames a lesson and removes unit 2.
    const edited = packTrack(own);
    edited.lessons = edited.lessons.filter((l) => l.unitId !== 'u2').map((l) => (l.id === 'l1' ? { ...l, title: 'Nova' } : l));
    edited.questions = edited.questions.filter((q) => q.unitId !== 'u2');
    edited.concepts = edited.concepts.filter((c) => c.unitId !== 'u2');
    edited.units = edited.units.filter((u) => u.id !== 'u2');
    await repo.saveClassTrack(localizePackage(checkPackage(edited), opts), { ...link, version: 2 });

    const back = await repo.getTrackTree(v1.track.id);
    expect(back!.units.length).toBe(1);
    expect(back!.lessons.find((l) => l.id.endsWith('l1'))!.title).toBe('Nova');
    expect((await repo.getAttemptsForQuestions([q1.id])).length).toBe(1);
    expect((await repo.getConceptStates([`${opts.prefix}c1`])).get(`${opts.prefix}c1`)!.mastery).toBeGreaterThan(0.15);
    expect((await repo.listClassTracks())[0]!.version).toBe(2);
  });

  it('rejects broken packages', () => {
    expect(() => checkPackage({ format: 'x' })).toThrow(/inválido/);
    expect(() => checkPackage({ format: 'study-quest-track', version: 1, track: { title: 't' }, units: [], concepts: [], lessons: [], questions: [] })).toThrow(/unidades/);
  });
});
