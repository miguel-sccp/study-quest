import { describe, expect, it } from 'vitest';
import { GUESSED_THEMES, PAST_ENEM_THEMES, decodeChoice, encodeChoice, themeText } from './essayThemes';

describe('temas da redação', () => {
  it('um tema por ano, de 1998 a 2026, sem repetir', () => {
    const years = PAST_ENEM_THEMES.map((t) => t.year);
    expect(new Set(years).size).toBe(years.length);
    expect(Math.min(...years)).toBe(1998);
    expect(Math.max(...years)).toBe(2026);
    expect(years.length).toBe(2026 - 1998 + 1);
  });
  it('palpite nunca é igual a um tema que já caiu', () => {
    const past = new Set(PAST_ENEM_THEMES.map((t) => t.theme.toLowerCase()));
    for (const g of GUESSED_THEMES) expect(past.has(g.toLowerCase())).toBe(false);
  });
  it('escolha vira o texto certo e volta igual', () => {
    expect(themeText({ kind: 'enem', year: 2024 }, '')).toBe('Desafios para a valorização da herança africana no Brasil');
    expect(themeText({ kind: 'palpite', index: 0 }, '')).toBe(GUESSED_THEMES[0]);
    expect(themeText({ kind: 'livre' }, 'Meu tema')).toBe('Meu tema');
    for (const c of [{ kind: 'livre' } as const, { kind: 'enem', year: 2010 } as const, { kind: 'palpite', index: 2 } as const])
      expect(decodeChoice(encodeChoice(c))).toEqual(c);
    expect(decodeChoice('enem:1900')).toEqual({ kind: 'livre' });
  });
});
