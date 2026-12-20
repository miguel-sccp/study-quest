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
  it('desde o início vem depois de moderador e antes de testador', () => {
    expect(greetingFor({ ...none, founder: true, tester: true }, 'Bom dia', 'Rui')).toBe('Bom dia, veterano Rui');
    expect(greetingFor({ ...none, founder: true, moderator: true }, 'Bom dia', 'Rui')).toBe('Bom dia, guardião Rui');
  });
  it('conta especial: "Bem-vinda, princesa", depois só do dono', () => {
    expect(greetingFor({ ...none, special: true, moderator: true, tester: true }, 'Bom dia', 'Ana')).toBe('Bem-vinda, princesa');
    expect(greetingFor({ ...none, owner: true, special: true }, 'Bom dia', 'Ana')).toBe('Bem-vindo, mestre');
  });
});
