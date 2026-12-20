import { describe, expect, it } from 'vitest';
import { AVATARS, avatarFor, DEFAULT_AVATAR, frameFor, unlockedFrames } from './avatar';

describe('avatar', () => {
  it('ids são únicos', () => {
    expect(new Set(AVATARS.map((a) => a.id)).size).toBe(AVATARS.length);
  });
  it('básico vale para todos', () => {
    expect(avatarFor('coruja', false).id).toBe('coruja');
  });
  it('avatar Premium só aparece com Premium', () => {
    expect(avatarFor('dragao', true).id).toBe('dragao');
    expect(avatarFor('dragao', false)).toBe(DEFAULT_AVATAR);
  });
  it('id desconhecido ou vazio usa o padrão', () => {
    expect(avatarFor(undefined, true)).toBe(DEFAULT_AVATAR);
    expect(avatarFor('xyz', true)).toBe(DEFAULT_AVATAR);
  });
});

describe('molduras', () => {
  const base = { premium: false, tester: false, studyDays: 0 };
  it('sem nada, só "nenhuma"', () => {
    expect([...unlockedFrames(base)]).toEqual(['nenhuma']);
    expect(frameFor('explosiva', base)).toBe('nenhuma');
  });
  it('testador com Premium ganha a explosiva', () => {
    expect(frameFor('explosiva', { ...base, premium: true, tester: true })).toBe('explosiva');
  });
  it('30 dias de estudo com Premium ganha a explosiva de 30 dias', () => {
    expect(frameFor('explosiva-30', { ...base, premium: true, studyDays: 29 })).toBe('dourada');
    expect(frameFor('explosiva-30', { ...base, premium: true, studyDays: 30 })).toBe('explosiva-30');
  });
  it('sem Premium, nenhuma moldura, mesmo testador com 30 dias', () => {
    expect(frameFor('explosiva', { premium: false, tester: true, studyDays: 40 })).toBe('nenhuma');
    expect([...unlockedFrames({ premium: false, tester: true, studyDays: 40 })]).toEqual(['nenhuma']);
  });
  it('Premium sem escolha usa a dourada', () => {
    expect(frameFor(undefined, { ...base, premium: true })).toBe('dourada');
  });
  it('coroa é só do dono, com ou sem Premium, e é a padrão dele', () => {
    const base2 = { premium: false, tester: false, studyDays: 0 };
    expect(unlockedFrames(base2).has('coroa')).toBe(false);
    expect(frameFor('coroa', { ...base2, premium: true })).toBe('dourada');
    expect(frameFor('coroa', { ...base2, owner: true })).toBe('coroa');
    expect(frameFor(undefined, { ...base2, owner: true, premium: true })).toBe('coroa');
    expect(frameFor('dourada', { ...base2, owner: true, premium: true })).toBe('dourada');
  });
});

describe('moldura de professor', () => {
  const base = { premium: false, tester: false, studyDays: 0 };
  it('só o plano Professor libera', () => {
    expect(unlockedFrames(base).has('professor')).toBe(false);
    expect(unlockedFrames({ ...base, premium: true }).has('professor')).toBe(false);
    expect(unlockedFrames({ ...base, teacher: true }).has('professor')).toBe(true);
  });
  it('é a moldura padrão do professor, e a coroa do dono vem antes', () => {
    expect(frameFor(undefined, { ...base, teacher: true, premium: true })).toBe('professor');
    expect(frameFor(undefined, { ...base, teacher: true, owner: true })).toBe('coroa');
    expect(frameFor('professor', { ...base, premium: true })).toBe('dourada');
  });
});

describe('moldura de coração (conta especial)', () => {
  const base = { premium: false, tester: false, studyDays: 0 };
  it('só a conta especial libera, com ou sem Premium', () => {
    expect(unlockedFrames(base).has('coracao')).toBe(false);
    expect(unlockedFrames({ ...base, premium: true }).has('coracao')).toBe(false);
    expect(unlockedFrames({ ...base, special: true }).has('coracao')).toBe(true);
    expect(frameFor('coracao', { ...base, premium: true })).toBe('dourada');
  });
  it('é a padrão dela, e a coroa do dono vem antes', () => {
    expect(frameFor(undefined, { ...base, special: true, premium: true })).toBe('coracao');
    expect(frameFor(undefined, { ...base, special: true, owner: true })).toBe('coroa');
    expect(frameFor('dourada', { ...base, special: true, premium: true })).toBe('dourada');
  });
});
