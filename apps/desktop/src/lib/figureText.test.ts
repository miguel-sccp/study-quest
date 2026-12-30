import { expect, it } from 'vitest';
import { FIGURE_PHRASES } from '@sq/core';
import { FIGURE_LABELS } from './figureText';
import { spriteFor } from '../ui/FigureSprites';

it('toda frase que descreve uma imagem está na lista traduzida', () => {
  expect([...FIGURE_LABELS].sort()).toEqual([...FIGURE_PHRASES].sort());
});
it('o desenho só entra quando o nome é o dele', () => {
  expect(spriteFor('Capim')).toBe('capim');
  expect(spriteFor('O sapo')).toBe('sapo');
  expect(spriteFor('Evaporação')).toBe('vapor');
  for (const x of ['Sapo-boi venenoso', 'Peixe-boi', 'Estado Novo', 'Bactérias', '?']) expect(spriteFor(x), x).toBeNull();
});
