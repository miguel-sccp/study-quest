import { describe, expect, it } from 'vitest';
import { classExamToMock, newClassExamTitle, type ClassExam } from './teacher';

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
