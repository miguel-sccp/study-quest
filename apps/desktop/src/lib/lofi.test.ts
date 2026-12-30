import { describe, expect, it } from 'vitest';
import { PROGRESSIONS, drumPattern, musicVolume, musicWanted } from './lofi';
import { activityMode } from './teacherPlan';

describe('música lo-fi', () => {
  it('acordes de 4 notas e bateria com bumbo, caixa e chimbal', () => {
    for (const p of PROGRESSIONS) for (const chord of p) expect(chord).toHaveLength(4);
    const steps = Array.from({ length: 8 }, (_, i) => drumPattern(i));
    expect(steps.filter((s) => s.kick).length).toBe(2);
    expect(steps.filter((s) => s.snare).length).toBe(2);
    expect(steps.every((s) => s.hat)).toBe(true);
  });
  it('começa desligada e com volume no meio', () => {
    expect(musicWanted()).toBe(false);
    expect(musicVolume()).toBe(0.5);
  });
});

describe('toda atividade da turma dá para fazer no app', () => {
  it('cada tipo tem um jeito de fazer', () => {
    expect(activityMode({ kind: 'prova', examId: 'e1', trackId: null })).toBe('questoes');
    expect(activityMode({ kind: 'prova', examId: null, trackId: null })).toBe('entrega');
    expect(activityMode({ kind: 'trilha', examId: null, trackId: 't1' })).toBe('trilha');
    expect(activityMode({ kind: 'redacao', examId: null, trackId: null })).toBe('redacao');
    expect(activityMode({ kind: 'aula', examId: null, trackId: null })).toBe('aula');
    for (const kind of ['tarefa', 'trabalho', 'simulado', 'outro'] as const) expect(activityMode({ kind, examId: null, trackId: null })).toBe('entrega');
  });
});
