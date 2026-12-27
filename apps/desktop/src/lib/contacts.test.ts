import { describe, expect, it } from 'vitest';
import { canPickContact, cleanName, namesToSearch } from './contacts';

describe('contato escolhido', () => {
  it('limpa emoji e símbolo do nome', () => {
    expect(cleanName('  Ana 💚 (escola) ')).toBe('Ana escola');
    expect(cleanName("João D'Ávila")).toBe("João D'Ávila");
    expect(cleanName('🐱')).toBeNull();
    expect(cleanName(undefined)).toBeNull();
  });
  it('procura o nome inteiro e depois só o primeiro', () => {
    expect(namesToSearch('Ana Souza')).toEqual(['Ana Souza', 'Ana']);
    expect(namesToSearch('Ana')).toEqual(['Ana']);
    expect(namesToSearch('Jo Silva')).toEqual(['Jo Silva']);
    expect(namesToSearch('Jo')).toEqual([]);
  });
  it('fora do Android o botão não aparece', () => expect(canPickContact()).toBe(false));
});
