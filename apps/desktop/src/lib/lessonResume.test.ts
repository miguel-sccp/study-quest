import { describe, expect, it } from 'vitest';
import { clearResume, loadResume, RESUME_DAYS, saveResume, type QuizResume } from './lessonResume';

function store() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; } };
}
const quiz = { xp: 20, answered: 3 } as QuizResume;

describe('voltar para onde parou na lição', () => {
  it('guarda o passo da leitura e depois a prática', () => {
    const s = store();
    expect(loadResume('a', 1000, s)).toBeNull();
    saveResume('a', { phase: 'read', step: 2 }, 1000, s);
    saveResume('a', { phase: 'quiz', quiz }, 2000, s);
    expect(loadResume('a', 3000, s)).toEqual({ at: 2000, step: 2, phase: 'quiz', quiz });
    expect(loadResume('b', 3000, s)).toBeNull();
    clearResume('a', s);
    expect(loadResume('a', 3000, s)).toBeNull();
  });
  it('esquece depois de alguns dias e ignora dado estragado', () => {
    const s = store();
    saveResume('a', { step: 1 }, 0, s);
    expect(loadResume('a', RESUME_DAYS * 86_400_000 + 1, s)).toBeNull();
    s.setItem('sq-licao:a', '{estragado');
    expect(loadResume('a', 1, s)).toBeNull();
    expect(() => saveResume('a', { step: 1 }, 1, null)).not.toThrow();
  });
});
