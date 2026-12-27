import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MathText } from '../ui/MathText';
import { renderMathFragment } from '../ui/mathFragment';

/** No simulado de 27/12/2026 a equação aparecia com o código em vermelho e tudo junto. */
describe('equação química escrita com \\ce', () => {
  const eq = '\\ce{MnO4- + 5Fe^{2+} + 8H+ -> Mn^{2+} + 5Fe^{3+} + 4H2O}';
  it('é desenhada, sem código na tela', () => {
    expect('html' in renderMathFragment(eq)).toBe(true);
    const html = renderToStaticMarkup(createElement(MathText, { children: `$${eq}$` }));
    expect(html).toContain('katex');
    expect(html).not.toContain('katex-error');
    expect(html).not.toContain('#cc0000');
  });
});
