import { describe, expect, it } from 'vitest';
import { AD_EVERY, adAllowed, countLesson, loadAd, takeAd } from './premiumAd';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('quem pode ver o anúncio', () => {
  it('criança não vê, e quem não disse a série também não', () => {
    for (const g of ['f1-5', 'f6'] as const) expect(adAllowed('aluno', g)).toBe(false);
    expect(adAllowed('aluno', null)).toBe(false);
    expect(adAllowed('estudante', null)).toBe(false);
    expect(adAllowed(null, null)).toBe(false);
  });
  it('do 7º ano em diante e professor veem', () => {
    for (const g of ['f7', 'f8', 'f9', '1', '2', '3', 'faculdade'] as const) expect(adAllowed('aluno', g)).toBe(true);
    expect(adAllowed('professor', null)).toBe(true);
  });
});

describe('uma vez a cada 3 lições', () => {
  it('avisa na primeira lição e mostra só na terceira, depois na sexta', () => {
    const s = memory();
    const shown: number[] = [];
    const told: number[] = [];
    for (let i = 1; i <= 7; i++) {
      if (countLesson(s).notice) told.push(i);
      if (takeAd(s)) shown.push(i);
    }
    expect(told).toEqual([1]);
    expect(shown).toEqual([AD_EVERY, AD_EVERY * 2]);
  });
  it('saiu pelo X antes do anúncio: ele fica para a próxima lição, sem acumular', () => {
    const s = memory();
    for (let i = 0; i < 5; i++) countLesson(s);
    expect(takeAd(s)).toBe(true);
    expect(takeAd(s)).toBe(false);
  });
  it('sem espaço no aparelho ou com dado estragado, não mostra', () => {
    const full = { getItem: () => null, setItem: () => { throw new Error('cheio'); } };
    expect(countLesson(full).notice).toBe(false);
    expect(takeAd(full)).toBe(false);
    expect(takeAd(null)).toBe(false);
    expect(loadAd({ getItem: () => '{oi', setItem: () => undefined })).toEqual({ n: 0, told: false });
  });
});
