import { beforeEach, describe, expect, it, vi } from 'vitest';
import { classExamToMock, examTimeLeft, myClassExams, newClassExamTitle, submitClassExam, withGrading, type ClassExam } from './teacher';
import { enemScore } from './enem';
import { summarizeEnem } from './monthlyReport';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('./cloud', () => ({ cloud: () => ({ rpc }), cloudError: (e: Error) => e, listClasses: vi.fn() }));
beforeEach(() => rpc.mockReset());

const exam: ClassExam = {
  id: 'abc', classId: 'c1', className: '3º A', title: 'Simulado 1 da turma', kind: 'real', areas: ['matematica'], due: null, createdAt: '2026-12-20T00:00:00Z',
  isOwner: false, questions: [{ area: 'matematica', topic: 'x', text: 'Quanto é 2+2?', options: ['3', '4', '5', '6', '7'], correct: 1, explanation: '' } as never],
  myCorrect: null, myTotal: null, doneCount: null, avgPct: null,
};

describe('simulado da turma', () => {
  it('vira um simulado no aparelho, ligado ao do professor', () => {
    const m = classExamToMock(exam);
    expect(m.id).toBe('turma_abc');
    expect(m.kind).toBe('turma');
    expect(m.classExamId).toBe('abc');
    expect(m.title).toBe('Simulado 1 da turma');
    expect(m.answers).toEqual([null]);
    expect(m.finishedAt).toBeNull();
  });
  it('nome padrão numerado', () => {
    expect(newClassExamTitle(3)).toBe('Simulado 3 da turma');
  });
});

describe('prova da turma corrigida no servidor', () => {
  const semResposta = { area: 'matematica', topic: 'x', text: 'Quanto é 2+2?', options: ['3', '4', '5', '6', '7'] };
  const row = { id: 'abc', class_id: 'c1', class_name: '3º A', title: 'Prova', kind: 'real', areas: ['matematica'], due: null, created_at: '2026-12-20T00:00:00Z', is_owner: false, questions: [semResposta], my_correct: null, my_total: null, done_count: null, avg_pct: null };

  it('sem a resposta do servidor, nenhuma opção conta como certa', async () => {
    rpc.mockResolvedValue({ data: [row], error: null });
    const [e] = await myClassExams();
    expect(rpc).toHaveBeenCalledWith('my_class_exams_v2', undefined);
    expect(e!.questions![0]).toMatchObject({ correct: -1, explanation: '' });
    for (const a of [null, 0, 1, 2, 3, 4]) expect(enemScore({ ...classExamToMock(e!), answers: [a] }).right).toBe(0);
  });
  it('do professor vem sem questões', async () => {
    rpc.mockResolvedValue({ data: [{ ...row, is_owner: true, questions: null }], error: null });
    expect((await myClassExams())[0]!.questions).toBeNull();
  });
  it('manda as respostas, não a nota, e mostra a correção que voltou', async () => {
    const graded = { correct: 1, total: 1, questions: [{ ...semResposta, correct: 1, explanation: '2+2=4' }] };
    rpc.mockResolvedValue({ data: graded, error: null });
    const g = await submitClassExam('abc', [1]);
    expect(rpc).toHaveBeenCalledWith('submit_class_exam_answers', { p_exam: 'abc', p_answers: [1] });
    const m = withGrading({ ...classExamToMock(exam), answers: [1], finishedAt: '2026-12-30T12:00:00Z', unsent: true }, g);
    expect(m.unsent).toBe(false);
    expect(enemScore(m)).toEqual({ right: 1, total: 1, pct: 100 });
    expect(m.questions[0]!.explanation).toBe('2+2=4');
  });
  it('prova terminada e não enviada fica fora do relatório do mês', () => {
    const m = { ...classExamToMock(exam), answers: [1], finishedAt: '2026-12-15T12:00:00Z' };
    expect(summarizeEnem([m], '2026-12').mocks).toBe(1);
    expect(summarizeEnem([{ ...m, unsent: true }], '2026-12').mocks).toBe(0);
  });
});

describe('tempo limite do simulado da turma', () => {
  const start = '2027-01-10T12:00:00.000Z';
  it('conta desde a primeira abertura', () => {
    expect(examTimeLeft(start, 60, Date.parse('2027-01-10T12:15:00Z'))).toBe(45 * 60_000);
  });
  it('acaba em zero, nunca negativo, mesmo voltando no dia seguinte', () => {
    expect(examTimeLeft(start, 60, Date.parse('2027-01-10T13:00:00Z'))).toBe(0);
    expect(examTimeLeft(start, 60, Date.parse('2027-01-11T13:00:00Z'))).toBe(0);
  });
});
