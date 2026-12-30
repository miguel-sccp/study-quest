import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MathText, hasMath } from './MathText';

const html = (s: string) => renderToStaticMarkup(createElement(MathText, null, s));

describe('fórmula no título', () => {
  it('título sem fórmula fica como está', () => {
    expect(hasMath('Frações e decimais')).toBe(false);
    expect(html('Frações e decimais')).toBe('Frações e decimais');
  });

  it('\\( \\) e $ $ viram fórmula desenhada, sem o código LaTeX aparecendo', () => {
    for (const s of ['Exemplo: \\(\\frac{7}{10}\\) para decimal', 'Exemplo: $\\frac{7}{10}$ para decimal']) {
      const out = html(s);
      expect(out).toContain('class="katex"');
      expect(out).toContain('Exemplo:');
      expect(out).toContain('para decimal');
      expect(out).not.toMatch(/\\\(|<p>/);
    }
  });
});
