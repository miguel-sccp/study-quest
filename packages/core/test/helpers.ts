import initSqlJs from 'sql.js';
import { Repo, SqlJsDriver, newId, type TrackTree, type Question, type Lesson } from '../src';

export async function memoryRepo(): Promise<{ repo: Repo; driver: SqlJsDriver }> {
  const SQL = await initSqlJs();
  const driver = await SqlJsDriver.create(SQL);
  return { repo: await Repo.open(driver), driver };
}

export function q(over: Partial<Question> & { id: string; unitId: string }): Question {
  return {
    lessonId: null, conceptIds: [], difficulty: 3, prompt: 'p', explanation: 'e', hints: [], variantGroup: null,
    sourceRefs: [], origin: 'manual', validated: true, type: 'short_answer', accepted: ['ok'], ...over,
  } as Question;
}

export async function sampleTree(repo: Repo): Promise<TrackTree> {
  const subj = await repo.createSubject('Biologia', '#4ade80');
  const trackId = newId('trk_');
  const lesson = (id: string, unitId: string, ord: number, kind: Lesson['kind'], conceptIds: string[]): Lesson => ({
    id, unitId, ord, kind, title: id, sections: [{ kind: 'explanation', body: 'Texto com $x^2$' }], conceptIds, estMinutes: 10, status: 'ready', origin: 'manual',
  });
  const tree: TrackTree = {
    track: { id: trackId, subjectId: subj.id, materialId: null, title: 'Células', description: '', status: 'active', origin: 'manual', createdAt: new Date().toISOString() },
    units: [
      { id: 'u1', trackId, ord: 1, title: 'Organelas', summary: '', difficulty: 2, importance: 4, estMinutes: 30, prerequisiteIds: [], sourceRefs: [] },
      { id: 'u2', trackId, ord: 2, title: 'Membrana', summary: '', difficulty: 3, importance: 3, estMinutes: 30, prerequisiteIds: [], sourceRefs: [] },
    ],
    concepts: [
      { id: 'c1', trackId, unitId: 'u1', name: 'Mitocôndria', definition: 'Respiração celular', kind: 'concept', sourceRefs: [] },
      { id: 'c2', trackId, unitId: 'u2', name: 'Bicamada', definition: '', kind: 'concept', sourceRefs: [] },
    ],
    lessons: [lesson('l1', 'u1', 1, 'lesson', ['c1']), lesson('b1', 'u1', 2, 'boss', ['c1']), lesson('l2', 'u2', 1, 'lesson', ['c2'])],
    questions: [
      q({ id: 'q1', unitId: 'u1', lessonId: 'l1', conceptIds: ['c1'], accepted: ['mitocôndria'], variantGroup: 'g1' }),
      q({ id: 'q2', unitId: 'u1', lessonId: 'l1', conceptIds: ['c1'], type: 'true_false', answer: true } as never),
      q({ id: 'q3', unitId: 'u2', lessonId: 'l2', conceptIds: ['c2'], type: 'numeric', answer: 2 } as never),
    ],
  };
  await repo.saveTrackTree(tree);
  return tree;
}
