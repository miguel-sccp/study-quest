import { describe, expect, it } from 'vitest';
import { repairLatexEscapes, tidyMath } from '../src/ai/mathText';

describe('repairLatexEscapes', () => {
  it('conserta LaTeX sem barra dupla dentro do JSON', () => {
    const raw = '{"a": "\\frac{1}{2} e \\sqrt{x} e \\times 3 e \\neq 0", "b": "linha\\nnova \\"aspas\\" \\u00e9"}';
    const v = JSON.parse(repairLatexEscapes(raw)) as { a: string; b: string };
    expect(v.a).toBe('\\frac{1}{2} e \\sqrt{x} e \\times 3 e \\neq 0');
    expect(v.b).toBe('linha\nnova "aspas" é');
  });

  it('não mexe no que já está certo', () => {
    const raw = '{"a": "\\\\frac{1}{2}", "n": "fim\\n"}';
    expect(JSON.parse(repairLatexEscapes(raw))).toEqual({ a: '\\frac{1}{2}', n: 'fim\n' });
  });

  it('não confunde quebra de linha seguida de palavra com comando', () => {
    const raw = '{"a": "um\\nequação"}';
    expect((JSON.parse(repairLatexEscapes(raw)) as { a: string }).a).toBe('um\nequação');
  });
});

describe('tidyMath', () => {
  it('troca \\( \\) e \\[ \\] pelo formato do app', () => {
    expect(tidyMath('Temos \\(x^2\\) e \\[a+b\\]')).toBe('Temos $x^2$ e \n$$\na+b\n$$');
  });

  it('tira fórmula de bloco de código', () => {
    expect(tidyMath('Veja:\n```latex\nx = \\frac{-b}{2a}\n```')).toBe('Veja:\n\n$$\nx = \\frac{-b}{2a}\n$$');
    expect(tidyMath('```\nx^2 + 1 = 0\n```')).toBe('$$\nx^2 + 1 = 0\n$$');
  });

  it('deixa código de programação como está', () => {
    const code = '```python\nprint(x**2)\n```';
    expect(tidyMath(code)).toBe(code);
    expect(tidyMath('use `print(x)`')).toBe('use `print(x)`');
  });

  it('transforma fórmula entre crases', () => {
    expect(tidyMath('A área é `\\pi r^2`.')).toBe('A área é $\\pi r^2$.');
  });

  it('não deixa dinheiro virar fórmula', () => {
    expect(tidyMath('Custa R$ 10 ou R$20')).toBe('Custa R\\$ 10 ou R\\$20');
  });
});
