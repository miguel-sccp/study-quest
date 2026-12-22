import { describe, expect, it } from 'vitest';
import { gradebookCsv, heatLevel, inactiveStudents, lessonTracks, parseBoard, parseGrade, pendingActivities, termOf, totalsByTerm, type GradeCell, type MyActivity } from './teacherPlan';

describe('plano Professor', () => {
  it('bimestre pela data, igual ao servidor', () => {
    expect(['2027-02-10', '2027-04-30', '2027-05-01', '2027-07-31', '2027-08-01', '2027-09-30', '2027-10-01', '2027-01-15'].map(termOf)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  });

  it('soma por bimestre só o que já tem nota', () => {
    const acts = [{ term: 1, points: 10 }, { term: 1, points: 3 }, { term: 2, points: 5 }, { term: 1, points: null }];
    const grades = [8, null, 4.5, 2];
    expect(totalsByTerm(acts, (i) => grades[i]!)).toEqual([
      { term: 1, got: 8, max: 10, graded: 1 },
      { term: 2, got: 4.5, max: 5, graded: 1 },
    ]);
  });

  it('aceita nota com vírgula e recusa texto', () => {
    expect(parseGrade('8,5')).toBe(8.5);
    expect(parseGrade(' ')).toBeNull();
    expect(parseGrade('abc')).toBe('invalid');
    expect(parseGrade('-1')).toBe('invalid');
  });

  it('acha quem sumiu há 7 dias ou nunca estudou', () => {
    const now = Date.parse('2027-03-20T12:00:00Z');
    const m = [{ id: 'a', lastSeen: '2027-03-19T12:00:00Z' }, { id: 'b', lastSeen: '2027-03-10T12:00:00Z' }, { id: 'c', lastSeen: null }];
    expect(inactiveStudents(m, 7, now).map((x) => x.id)).toEqual(['b', 'c']);
  });

  it('planilha do boletim com totais por bimestre', () => {
    const acts = [
      { id: 'p1', title: 'Prova 1', term: 1, points: 10, kind: 'prova' as const },
      { id: 't1', title: 'Trabalho; grupo', term: 1, points: 3, kind: 'trabalho' as const },
      { id: 'x', title: 'Leitura', term: 1, points: null, kind: 'tarefa' as const },
    ];
    const cells: GradeCell[] = [
      { userId: 'u2', name: 'Bia', activityId: 'p1', doneAt: null, grade: 7.5, feedback: null, essay: null, essayAi: null },
      { userId: 'u2', name: 'Bia', activityId: 't1', doneAt: null, grade: 3, feedback: null, essay: null, essayAi: null },
      { userId: 'u1', name: 'Ana', activityId: 'p1', doneAt: null, grade: null, feedback: null, essay: null, essayAi: null },
    ];
    const csv = gradebookCsv(acts, cells).replace('\uFEFF', '').split('\r\n');
    expect(csv[0]).toBe('Aluno;1º bimestre - Prova: Prova 1 (10);"1º bimestre - Trabalho: Trabalho; grupo (3)";Total 1º bimestre');
    expect(csv[1]).toBe('Ana;;;');
    expect(csv[2]).toBe('Bia;7,5;3;10,5');
  });

  it('mapa de calor em 4 faixas', () => {
    expect([heatLevel(0, 0), heatLevel(10, 1), heatLevel(10, 3), heatLevel(10, 5), heatLevel(10, 9)]).toEqual([null, 0, 1, 2, 3]);
  });

  it('avisa no Início as tarefas com prazo perto ou novas', () => {
    const now = new Date('2027-03-20T12:00:00Z');
    const base = { classId: 'c', className: 'Turma', kind: 'tarefa' as const, done: false, createdAt: '2027-03-01T00:00:00Z' };
    const list: MyActivity[] = [
      { ...base, id: 'longe', title: 'a', due: '2027-04-30' },
      { ...base, id: 'perto', title: 'b', due: '2027-03-22' },
      { ...base, id: 'feita', title: 'c', due: '2027-03-21', done: true },
      { ...base, id: 'nova', title: 'd', due: null, createdAt: '2027-03-19T12:00:00Z' },
      { ...base, id: 'vencida', title: 'e', due: '2027-03-10' },
    ];
    expect(pendingActivities(list, now).map((a) => a.id)).toEqual(['perto', 'nova']);
  });

  it('aulas viram trilhas por matéria, em ordem', () => {
    const t = lessonTracks([
      { id: '2', subject: 'Física', title: 'B', url: 'https://x', position: 2 },
      { id: '1', subject: 'Física', title: 'A', url: 'https://x', position: 1 },
      { id: '3', subject: '', title: 'C', url: 'https://x', position: 3 },
    ]);
    expect(t.map((x) => [x.subject, x.lessons.map((l) => l.title)])).toEqual([['Física', ['A', 'B']], ['Geral', ['C']]]);
  });

  it('lê o quadro da turma do servidor', () => {
    const b = parseBoard({ is_owner: false, teacher_plan: true, grades_enabled: true, ranking_enabled: false, members: 2, activities: [{ id: 'a', title: 'Prova', kind: 'prova', description: '', due: null, points: '10.00', term: 1, created_at: 'x', my_grade: '8.00', my_done_at: null }], lessons: null, ranking: null });
    expect(b.activities[0]).toMatchObject({ points: 10, myGrade: 8, doneCount: null });
    expect(b.ranking).toBeNull();
  });
});
