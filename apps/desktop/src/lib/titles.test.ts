import { describe, expect, it } from 'vitest';
import { greetingFor } from './titles';

const none = { owner: false, moderator: false, tester: false };

describe('saudação', () => {
  it('normal para todos', () => {
    expect(greetingFor(none, 'Bom dia', 'Ana')).toBe('Bom dia, Ana');
    expect(greetingFor(undefined, 'Boa noite', '')).toBe('Boa noite');
  });
  it('dono vem antes de tudo', () => {
    expect(greetingFor({ owner: true, moderator: true, tester: true }, 'Bom dia', 'Miguel')).toBe('Bem-vindo, mestre');
  });
  it('moderador e testador', () => {
    expect(greetingFor({ ...none, moderator: true, tester: true }, 'Boa tarde', 'Bia')).toBe('Boa tarde, guardião Bia');
    expect(greetingFor({ ...none, tester: true }, 'Bom dia', 'Leo')).toBe('Bom dia, pioneiro Leo');
  });
});
