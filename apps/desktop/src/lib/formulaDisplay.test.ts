import { describe, expect, it } from 'vitest';
import { formulaLooksLikeCode, symbolTex } from './formulaDisplay';

describe('formulaLooksLikeCode', () => {
  it('reconhece comandos e código', () => {
    for (const s of ['javac NomeDoArquivo.java', 'java Main', 'git commit -m', 'python --version', 'print(x)', 'int x = 5;', 'console.log(soma)'])
      expect(formulaLooksLikeCode(s), s).toBe(true);
  });
  it('deixa as contas como matemática', () => {
    for (const s of ['E = mc^2', 'v = \\frac{\\Delta s}{\\Delta t}', 'PV = nRT', 'x + y', 'a^2 + b^2 = c^2', 'F = m \\cdot a', 'sen(x) = 1/2', 'v = d/t', 'A = b \\times h', 'f(x) = 2x + 1', '3.14'])
      expect(formulaLooksLikeCode(s), s).toBe(false);
  });
});

describe('symbolTex', () => {
  it('palavra inteira vira texto normal', () => {
    expect(symbolTex('NomeDoArquivo')).toBe('\\text{NomeDoArquivo}');
    expect(symbolTex('massa')).toBe('\\text{massa}');
  });
  it('símbolos de conta ficam como estão', () => {
    for (const s of ['v', '\\Delta s', 'x_1', 'PV', 'sen'])
      expect(symbolTex(s)).toBe(s);
  });
});
