import { describe, expect, it } from 'vitest';
import { isOffensiveName, normalizeName } from './names';

describe('nomes ofensivos', () => {
  it('aceita nomes e apelidos comuns', () => {
    for (const n of ['Miguel', 'MiguelSQ', 'Ana Clara', 'Cucamonga', 'Paulinho', 'Picachu', 'xX_Sniper_Xx', 'Rolando', 'Mapinguari', 'Catarina', 'João Pinto', 'Bichara', 'Cornélio', 'Macacão Azul'])
      expect(isOffensiveName(n), n).toBe(false);
  });
  it('recusa palavrões e xingamentos, também disfarçados', () => {
    for (const n of ['caralho', 'C4R4LH0', 'joaoidiota', 'Filho da Puta', 'vsf', 'Heil Hitler', 'm3rdaaaa', 'puta'])
      expect(isOffensiveName(n), n).toBe(true);
  });
  it('normaliza acento, número e letra repetida', () => {
    expect(normalizeName('Ãnnnnaa!!')).toBe('anai');
  });
});
