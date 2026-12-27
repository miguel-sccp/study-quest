import { describe, expect, it } from 'vitest';
import { classExamToMock, examTimeLeft, newClassExamTitle, type ClassExam } from './teacher';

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
