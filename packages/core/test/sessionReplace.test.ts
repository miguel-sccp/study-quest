import { describe, expect, it } from 'vitest';
import { PracticeSession, type Question } from '../src';
import { q } from './helpers';

describe('PracticeSession.replace (questão reportada refeita pela IA)', () => {
  it('troca a questão de mesmo id no conjunto e a próxima vez usa a nova', () => {
    const pool: Question[] = [q({ id: 'a', unitId: 'u', prompt: 'velha' })];
    const s = new PracticeSession(pool, new Map(), { goal: 1, seed: 1 });
    const first = s.next()!;
    expect(first.prompt).toBe('velha');
    expect(s.replace(q({ id: 'a', unitId: 'u', prompt: 'nova' }))).toBe(true);
    expect(pool[0]!.prompt).toBe('nova');
    // Errou: o retry volta com a versão nova.
    s.record(pool[0]!, { correct: false, score: 0, feedback: [] });
    expect(s.next()?.prompt).toBe('nova');
  });
  it('id desconhecido não muda nada', () => {
    const pool: Question[] = [q({ id: 'a', unitId: 'u' })];
    const s = new PracticeSession(pool, new Map(), { goal: 1, seed: 1 });
    expect(s.replace(q({ id: 'zzz', unitId: 'u' }))).toBe(false);
    expect(pool[0]!.id).toBe('a');
  });
});
