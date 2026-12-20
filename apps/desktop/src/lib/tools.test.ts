import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { calculate, CalcError, formatNumber } from './calc';
import { bestMove, evaluate, gameStatus } from './chessEngine';
import { detectLessonTools, TOOL_NAMES } from './tools';
import { detectLanguageLesson, parseTranslation } from './translator';
import { remoteResult } from './codeRunner';
import { catColors, catLevel } from './cat';

describe('ferramentinhas por matéria', () => {
  it('todas têm nome no diminutivo', () => {
    expect(Object.values(TOOL_NAMES)).toEqual(['terminalzinho', 'tabuleirozinho', 'tradutorzinho', 'calculadorazinha']);
  });
  it('escolhe pela matéria', () => {
    expect(detectLessonTools(['Java · Classes', 'Herança'], []).list).toEqual(['terminal']);
    expect(detectLessonTools(['Xadrez · Aberturas', 'Abertura italiana'], []).list).toEqual(['tabuleiro']);
    expect(detectLessonTools(['Inglês · Verbos', 'Simple past'], [])).toMatchObject({ list: ['tradutor'], language: 'en' });
    expect(detectLessonTools(['Física · Cinemática', 'MRU'], []).list).toEqual(['calculadora']);
    expect(detectLessonTools(['Biologia · Células', 'Mitocôndria'], ['texto']).list).toEqual([]);
  });
  it('idioma da lição', () => {
    expect(detectLanguageLesson(['Espanhol básico'])).toBe('es');
    expect(detectLanguageLesson(['Português · Crase'])).toBeNull();
  });
  it('separa tradução e dica', () => {
    expect(parseTranslation('"I am happy"\n\nDica: happy = feliz.')).toEqual({ translation: 'I am happy', tip: 'Dica: happy = feliz.' });
  });
});

describe('calculadorazinha', () => {
  it('faz contas do caderno', () => {
    expect(calculate('2 + 3 × 4')).toBe(14);
    expect(calculate('2^10')).toBe(1024);
    expect(calculate('(1,5 + 0,5) ÷ 4')).toBe(0.5);
    expect(calculate('√(16) + 3²')).toBe(13);
    expect(calculate('5!')).toBe(120);
    expect(calculate('50%')).toBe(0.5);
    expect(calculate('-2^2')).toBe(-4);
    expect(calculate('2π')).toBeCloseTo(6.2832, 4);
    expect(calculate('sen(30)')).toBeCloseTo(0.5, 10);
    expect(calculate('sen(pi/2)', false)).toBeCloseTo(1, 10);
    expect(calculate('log(1000)')).toBeCloseTo(3, 10);
  });
  it('explica o erro em português', () => {
    expect(() => calculate('1/0')).toThrow(CalcError);
    expect(() => calculate('(2+3')).toThrow('Falta fechar um parêntese.');
    expect(() => calculate('2 $ 3')).toThrow('Não entendi o símbolo "$".');
  });
  it('mostra com vírgula', () => {
    expect(formatNumber(0.1 + 0.2)).toBe('0,3');
    expect(formatNumber(1 / 3)).toBe('0,3333333333');
  });
});

describe('tabuleirozinho', () => {
  it('captura a dama de graça', () => {
    // Brancas jogam e a dama preta em d5 pode ser tomada pelo cavalo de c3.
    const fen = 'rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR w KQkq - 0 3';
    const m = bestMove(fen, 2, () => 0.5);
    expect(m?.san).toBe('Nxd5');
  });
  it('dá xeque-mate em um', () => {
    const fen = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1';
    expect(bestMove(fen, 2, () => 0.5)?.san).toBe('Rd8#');
  });
  it('fala a situação do jogo', () => {
    const g = new Chess('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
    g.move('Rd8');
    expect(gameStatus(g)).toEqual({ text: 'Xeque-mate! Vitória das brancas.', over: true });
    expect(evaluate(new Chess())).toBe(0);
  });
});

describe('terminalzinho no servidor', () => {
  it('junta saída e erros', () => {
    expect(remoteResult({ output: 'dobro 42\n', status: '0' })).toEqual({ output: 'dobro 42\n', error: undefined, where: 'servidor' });
    expect(remoteResult({ output: '', compilerError: 'prog.java:1: error: ; expected', status: '1' }).error).toContain('error');
    expect(remoteResult({ output: '', status: '1' }).error).toBe('O programa terminou com código 1.');
    expect(remoteResult({ output: '', signal: 'Killed' }).error).toMatch(/parado/);
  });
});

describe('gatinho', () => {
  it('apagado é preto no escuro e branco no claro; aceso fica mais laranja', () => {
    expect(catLevel(0)).toBe(0);
    expect(catLevel(30)).toBe(1);
    expect(catLevel(5)).toBeLessThan(catLevel(20));
    expect(catColors(0, 'dark').fur).toBe('#17181c');
    expect(catColors(0, 'light').fur).toBe('#fbfbfa');
    expect(catColors(1, 'dark').fur).toBe('#e8590c');
  });
});
