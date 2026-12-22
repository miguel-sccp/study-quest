import { describe, expect, it } from 'vitest';
import { accountFormError, DEFAULT_ROLE, ROLES, schoolLabel } from './accountType';

describe('tela de início (tipo de conta)', () => {
  it('"Só quero estudar" vem marcado e aparece primeiro', () => {
    expect(DEFAULT_ROLE).toBe('estudante');
    expect(ROLES[0]!.label).toBe('Só quero estudar');
  });
  it('professor precisa de escola; os outros não', () => {
    expect(accountFormError('estudante', null, '')).toBeNull();
    expect(accountFormError('aluno', null, '')).toBeNull();
    expect(accountFormError('professor', null, ' ')).toMatch(/escola/);
    expect(accountFormError('professor', 'id', '')).toBeNull();
    expect(accountFormError('professor', null, 'EE Fulano')).toBeNull();
  });
  it('nome da escola com cidade', () => {
    expect(schoolLabel({ id: '1', name: 'Colégio X', city: 'Guarulhos', uf: 'SP' })).toBe('Colégio X (Guarulhos/SP)');
    expect(schoolLabel({ id: '1', name: 'Senai', city: '', uf: '' })).toBe('Senai');
  });
});
