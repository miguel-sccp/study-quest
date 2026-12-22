import { describe, expect, it } from 'vitest';
import { splitBlankTemplate } from '@sq/core';
import { renderMathFragment } from './mathFragment';

describe('renderMathFragment', () => {
  it('desenha os pedaços da questão real com KaTeX, sem código na tela', () => {
    const segs = splitBlankTemplate('A função de agente é representada por \\(\\pi : {{0}} \\rightarrow {{1}}\\).', 2);
    const math = segs.filter((s) => s.kind === 'math');
    expect(math).toHaveLength(2);
    for (const m of math) {
      const r = renderMathFragment(m.tex);
      expect('html' in r).toBe(true);
      if ('html' in r) expect(r.html).toContain('katex');
    }
  });

  it('pedaço quebrado pela lacuna vira texto legível', () => {
    expect(renderMathFragment('\\frac{')).toEqual({ text: '' });
    expect(renderMathFragment('}{2}')).toEqual({ text: '/2' });
    expect(renderMathFragment('\\sqrt{ x \\cdot')).toEqual({ text: '√ x ·' });
  });
});
