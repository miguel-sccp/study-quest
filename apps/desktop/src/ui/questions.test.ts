import { describe, expect, it } from 'vitest';
import { blankWidth, choiceIndexForKey } from './questions';

describe('responder pelo teclado', () => {
  it('letra ou número escolhe a opção; o que não existe não faz nada', () => {
    expect(choiceIndexForKey('a', 4)).toBe(0);
    expect(choiceIndexForKey('D', 4)).toBe(3);
    expect(choiceIndexForKey('2', 4)).toBe(1);
    for (const k of ['e', '5', '0', 'Enter', ' ', 'ArrowDown']) expect(choiceIndexForKey(k, 4)).toBe(-1);
  });
});
describe('largura da lacuna', () => {
  it('cabe a resposta com mais de uma palavra, sem entregar o tamanho certinho de cada uma', () => {
    expect(blankWidth(['respiração celular aeróbica'], '')).toBeGreaterThan(blankWidth(['célula'], ''));
    expect(blankWidth(['a'], '')).toBe(blankWidth(['ab'], ''));
  });
});
