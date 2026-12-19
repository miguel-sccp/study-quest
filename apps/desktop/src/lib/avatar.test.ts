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
});
