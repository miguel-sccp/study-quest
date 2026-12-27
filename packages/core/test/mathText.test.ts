import { describe, expect, it } from 'vitest';
import { healLatexControls, repairLatexEscapes, tidyMath } from '../src/ai/mathText';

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

describe('fórmulas que apareciam como código (teste de 27/12)', () => {
  it('JSON válido com \\frac sem barra dupla não vira "rac{3}{3+5}"', async () => {
    const { extractJson } = await import('../src/ai/generate');
    // "\f" é um escape válido no JSON: a leitura passa e come a barra.
    const v = extractJson('{"e": "P = $\\frac{3}{3+5}$ e $2 \\times 3 \\neq 5$", "t": "linha 1\\nlinha 2\\te fim"}') as { e: string; t: string };
    expect(v.e).toBe('P = $\\frac{3}{3+5}$ e $2 \\times 3 \\neq 5$');
    expect(v.t).toBe('linha 1\nlinha 2\te fim');
    expect(healLatexControls('um\nequação\nno fim\nele')).toBe('um\nequação\nno fim\nele');
  });
  it('resposta do tutor: \\[ \\], colchete que perdeu a barra e comando solto viram fórmula', () => {
    expect(tidyMath('A forma geral é \\[ ax^{2}+bx+c=0 . \\] certo?')).toContain('$$\nax^{2}+bx+c=0 .\n$$');
    expect(tidyMath('A forma geral é\n[ ax^{2}+bx+c=0 . ]\ncerto?')).toContain('$$\nax^{2}+bx+c=0 .\n$$');
    expect(tidyMath('Logo \\frac{3}{3+5} = 0,375 é a resposta.')).toBe('Logo $\\frac{3}{3+5} = 0,375$ é a resposta.');
    expect(tidyMath('Temos v = \\frac{6,41}{2} \\approx 3,2.')).toBe('Temos $v = \\frac{6,41}{2} \\approx 3,2$.');
    expect(tidyMath('A área é \\pi r^2 e pronto')).toMatch(/^A área é \$\\pi/);
    expect(tidyMath('Vale \\sqrt{9} metros em 5 dias')).toBe('Vale $\\sqrt{9}$ metros em 5 dias');
  });
  it('espaço fino fora da fórmula não vira vírgula', () => {
    expect(tidyMath('942\\,cm³')).toBe('942\u202fcm³');
    expect(tidyMath('$1,96\\;\\text{m s}^{-2}$')).toBe('$1,96\\;\\text{m s}^{-2}$');
  });
  it('rodar duas vezes dá o mesmo resultado', () => {
    for (const s of ['Custa R$ 10 e \\frac{1}{2} do total', '\\[ x^2 \\]', 'a $x^2$ b `y^2`', '- V: $V_0 \\geq 24$\n- 6 caracteres !, @, #, \\$, \\*, &.', 'R\\$ 900,00 e R\\$ 5,00']) expect(tidyMath(tidyMath(s))).toBe(tidyMath(s));
  });
  it('não mexe em código nem em caminho do Windows', () => {
    expect(tidyMath('```bash\necho "R$ 10"\n```')).toBe('```bash\necho "R$ 10"\n```');
    expect(tidyMath('Abra C:\\Users\\nome')).toBe('Abra C:\\Users\\nome');
    expect(tidyMath('Lista [ um item ] e [x]')).toBe('Lista [ um item ] e [x]');
  });
  it('as provas reais continuam iguais', () => {
    const real = 'Considere $\\pi$ e a massa $18\\ \\mathrm{g\\ mol^{-1}}$, com R\\$ 1 500,00 e $\\frac{1}{50}$ e $\\frac{1}{60}$.';
    expect(tidyMath(real)).toBe(real);
  });
});

describe('extractJson com código no meio', () => {
  it('não confunde um bloco ```java dentro da lição com a resposta', async () => {
    const { extractJson } = await import('../src/ai/generate');
    const lesson = { sections: [{ kind: 'example', body: 'Veja:\n```java\npublic class Oi { public static void main(String[] a) { System.out.println("Oi"); } }\n```' }] };
    expect(extractJson(JSON.stringify(lesson))).toEqual(lesson);
    expect(extractJson('```json\n' + JSON.stringify(lesson) + '\n```')).toEqual(lesson);
    expect(extractJson('Aqui está:\n' + JSON.stringify(lesson) + '\nBons estudos!')).toEqual(lesson);
  });

  it('aceita quebra de linha crua dentro do texto', async () => {
    const { extractJson } = await import('../src/ai/generate');
    expect(extractJson('{"body": "linha 1\nlinha 2\tfim"}')).toEqual({ body: 'linha 1\nlinha 2\tfim' });
  });
  it('fórmula entre colchetes no meio da frase', () => {
    expect(tidyMath('A equação é [ ax^{2}+bx+c=0 . ] e pronto.')).toBe('A equação é $ax^{2}+bx+c=0$ e pronto.');
    for (const same of ['Veja [ nota 1 ] e siga.', 'Lista a[ i ] do código', '[ texto ](https://x.y)']) expect(tidyMath(same)).toBe(same);
  });
});
