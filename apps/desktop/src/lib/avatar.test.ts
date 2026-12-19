import { describe, expect, it } from 'vitest';
import { AVATARS, avatarFor, DEFAULT_AVATAR } from './avatar';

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
