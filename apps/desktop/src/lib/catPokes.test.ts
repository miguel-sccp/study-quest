import { describe, expect, it } from 'vitest';
import { FIXED_CAT_PHRASES } from './catPhrases';
import { createPokes, POKE_CALM_MS, POKE_GAP_MS, POKE_LINES, POKE_MS } from './catPokes';
import { swat } from './swat';

const run = (clicks: number, calm = false) => {
  const p = createPokes();
  return Array.from({ length: clicks }, (_, i) => p.poke((i + 1) * 1000, calm)!);
};

describe('cutucar o Otto', () => {
  it('nem todo clique vira fala: gesto, fala, gesto, bronca, gesto, aviso e some', () => {
    const r = run(7);
    expect(r.map((x) => !!x.line)).toEqual([false, true, false, true, false, true, false]);
    expect([r[1]!.move, r[3]!.move, r[5]!.move, r[6]!.move]).toEqual(['leve', 'bravo', 'aviso', 'esconde']);
    // Numa rodada ele mostra os três gestos, em ordem sorteada.
    expect([r[0]!.move, r[2]!.move, r[4]!.move].sort()).toEqual(['olho', 'rabo', 'tapa']);
    expect(r[3]!.line).toBe('Para de clicar em mim.');
    expect(r[5]!.line).toBe('Você vai se arrepender se clicar mais uma vez.');
  });
  it('no clique nunca sai fala geral, e a bronca não repete em seguida', () => {
    const lines = run(70).flatMap((x) => x.line ?? []);
    for (const l of lines) expect(FIXED_CAT_PHRASES).not.toContain(l);
    const leves = run(28).filter((x) => x.move === 'leve').map((x) => x.line);
    expect(new Set(leves).size).toBe(POKE_LINES.leve.length);
  });
  it('clique duplo conta como um, e ele se acalma depois de um tempo parado', () => {
    const p = createPokes();
    expect(p.poke(1000)).not.toBeNull();
    expect(p.poke(1000 + POKE_GAP_MS - 1)).toBeNull();
    expect(p.poke(2000)!.move).toBe('leve');
    expect(p.poke(2000 + POKE_CALM_MS + 1)!.line).toBeUndefined(); // de volta ao começo: um gesto
  });
  it('fica 3 segundos escondido e volta no susto; de vez em quando volta quieto', () => {
    expect(POKE_MS.esconde + POKE_MS.vigia).toBe(3000);
    const p = createPokes();
    expect([1, 2, 3, 4].map(() => p.comeBack().move)).toEqual(['susto', 'susto', 'volta', 'susto']);
  });
  it('com "reduzir movimento" todo clique fala e ele volta sem susto', () => {
    expect(run(4, true).map((x) => x.move)).toEqual(['leve', 'bravo', 'aviso', 'esconde']);
    expect(createPokes().comeBack(true)).toEqual({ move: 'volta' });
  });
  it('o tapinha sai da pata mais perto e chega no clique', () => {
    const bases = [{ x: 85, y: 246 }, { x: 235, y: 246 }];
    const s = swat({ x: 215, y: 120 }, bases, 235, 60);
    expect(s.base.x).toBe(235);
    const rad = (s.deg * Math.PI) / 180;
    expect(s.base.x + Math.sin(rad) * s.len).toBeCloseTo(215);
    expect(s.base.y - Math.cos(rad) * s.len).toBeCloseTo(120);
    expect(swat({ x: 60, y: 300 }, bases, 235, 60).len).toBeGreaterThanOrEqual(60);
  });
});
