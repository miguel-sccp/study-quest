import { describe, expect, it } from 'vitest';
import { isUsernameLogin, normalizeUsername, USERNAME_RE } from './cloud';

describe('nome de usuário', () => {
  it('aceita minúsculas, números, _ e .', () => {
    expect(USERNAME_RE.test('maria_estuda')).toBe(true);
    expect(USERNAME_RE.test('joao.2026')).toBe(true);
    expect(USERNAME_RE.test('ab')).toBe(false);
    expect(USERNAME_RE.test('com espaço')).toBe(false);
    expect(USERNAME_RE.test('joão')).toBe(false);
  });

  it('normaliza o que a pessoa digita', () => {
    expect(normalizeUsername('  @Maria_Estuda ')).toBe('maria_estuda');
  });

  it('decide entre entrar por e-mail ou por nome de usuário', () => {
    expect(isUsernameLogin('maria_estuda')).toBe(true);
    expect(isUsernameLogin('Maria_Estuda')).toBe(true);
    expect(isUsernameLogin('maria@exemplo.com')).toBe(false);
    expect(isUsernameLogin('a')).toBe(false);
  });
});
