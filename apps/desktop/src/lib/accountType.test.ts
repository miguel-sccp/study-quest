import { describe, expect, it } from 'vitest';
import { accountFormError, GRADES, ROLES, schoolLabel } from './accountType';

describe('tela de início (tipo de conta)', () => {
  it('três opções, nenhuma marcada: precisa escolher', () => {
    expect(ROLES.map((r) => r.label)).toEqual(['Sou aluno', 'Sou professor', 'Só quero estudar']);
    expect(accountFormError(null, null, '')).toMatch(/Escolha/);
  });
  it('aluno escolhe a série (fundamental, médio ou faculdade); "Só quero estudar" não pede nada', () => {
    expect(GRADES.map((g) => g.id)).toEqual(['f1-5', 'f6', 'f7', 'f8', 'f9', '1', '2', '3', 'faculdade']);
    expect(accountFormError('aluno', null, '', null)).toMatch(/série/);
    expect(accountFormError('aluno', null, '', '3')).toBeNull();
    expect(accountFormError('estudante', null, '')).toBeNull();
  });
  it('professor precisa de escola', () => {
    expect(accountFormError('professor', null, ' ')).toMatch(/escola/);
    expect(accountFormError('professor', 'id', '')).toBeNull();
    expect(accountFormError('professor', null, 'EE Fulano')).toBeNull();
  });
  it('nome da escola com cidade', () => {
    expect(schoolLabel({ id: '1', name: 'Colégio X', city: 'Guarulhos', uf: 'SP' })).toBe('Colégio X (Guarulhos/SP)');
    expect(schoolLabel({ id: '1', name: 'Senai', city: '', uf: '' })).toBe('Senai');
  });
});
