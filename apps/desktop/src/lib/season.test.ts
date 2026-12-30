import { describe, expect, it } from 'vitest';
import { isChristmasSeason } from './season';

describe('isChristmasSeason', () => {
  it('liga de 1º de dezembro até 6 de janeiro', () => {
    expect(isChristmasSeason(new Date(2026, 11, 1))).toBe(true);
    expect(isChristmasSeason(new Date(2026, 11, 24))).toBe(true);
    expect(isChristmasSeason(new Date(2027, 0, 1))).toBe(true);
    expect(isChristmasSeason(new Date(2027, 0, 6, 23, 59))).toBe(true);
  });

  it('fica desligado no resto do ano', () => {
    expect(isChristmasSeason(new Date(2027, 0, 7))).toBe(false);
    expect(isChristmasSeason(new Date(2026, 10, 30))).toBe(false);
    expect(isChristmasSeason(new Date(2026, 6, 15))).toBe(false);
  });

  it('obedece a constante on/off', () => {
    expect(isChristmasSeason(new Date(2026, 6, 15), 'on')).toBe(true);
    expect(isChristmasSeason(new Date(2026, 11, 24), 'off')).toBe(false);
  });
});
