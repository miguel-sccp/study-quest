/**
 * Calculadorazinha: conta escrita do jeito que se escreve no caderno, sem eval.
 * Aceita + − × ÷ ^ %, parênteses, vírgula decimal, raiz/sqrt, sen/sin, cos, tg/tan, log, ln, abs, fatorial (!),
 * pi/π e e. Ângulos em graus ou radianos.
 */
import { t } from './i18n';

type Tok = { t: 'num'; v: number } | { t: 'op'; v: string } | { t: 'fn'; v: string } | { t: '(' } | { t: ')' };

const FNS: Record<string, (x: number, deg: boolean) => number> = {
  sqrt: (x) => Math.sqrt(x), raiz: (x) => Math.sqrt(x), cbrt: (x) => Math.cbrt(x),
  sin: (x, d) => Math.sin(d ? (x * Math.PI) / 180 : x), sen: (x, d) => Math.sin(d ? (x * Math.PI) / 180 : x),
  cos: (x, d) => Math.cos(d ? (x * Math.PI) / 180 : x),
  tan: (x, d) => Math.tan(d ? (x * Math.PI) / 180 : x), tg: (x, d) => Math.tan(d ? (x * Math.PI) / 180 : x),
  asin: (x, d) => (d ? (Math.asin(x) * 180) / Math.PI : Math.asin(x)),
  acos: (x, d) => (d ? (Math.acos(x) * 180) / Math.PI : Math.acos(x)),
  atan: (x, d) => (d ? (Math.atan(x) * 180) / Math.PI : Math.atan(x)),
  log: (x) => Math.log10(x), ln: (x) => Math.log(x), abs: (x) => Math.abs(x),
};
const CONSTS: Record<string, number> = { pi: Math.PI, 'π': Math.PI, e: Math.E };

export class CalcError extends Error {}

function tokenize(src: string): Tok[] {
  const s = src.replace(/×|·/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/√/g, 'sqrt').replace(/²/g, '^2').replace(/³/g, '^3').replace(/\s+/g, '');
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i]!;
    const num = /^(\d+(?:[.,]\d+)?|[.,]\d+)(?:e[+-]?\d+)?/i.exec(s.slice(i));
    if (num && /[\d.,]/.test(ch)) {
      out.push({ t: 'num', v: Number(num[0].replace(',', '.')) });
      i += num[0].length;
      continue;
    }
    const word = /^[a-zπ]+/i.exec(s.slice(i));
    if (word) {
      const w = word[0].toLowerCase();
      if (w in FNS) out.push({ t: 'fn', v: w });
      else if (w in CONSTS) out.push({ t: 'num', v: CONSTS[w]! });
      else throw new CalcError(t('Não conheço "{palavra}".', { palavra: word[0] }));
      i += word[0].length;
      continue;
    }
    if ('+-*/^%!'.includes(ch)) out.push({ t: 'op', v: ch });
    else if (ch === '(') out.push({ t: '(' });
    else if (ch === ')') out.push({ t: ')' });
    else throw new CalcError(t('Não entendi o símbolo "{simbolo}".', { simbolo: ch }));
    i++;
  }
  return out;
}

function factorial(n: number) {
  if (n < 0 || !Number.isInteger(n)) throw new CalcError(t('Fatorial só de número inteiro e positivo.'));
  if (n > 170) return Infinity;
  let r = 1;
  for (let k = 2; k <= n; k++) r *= k;
  return r;
}

/** Calcula a expressão. Lança CalcError com a explicação em português. */
export function calculate(src: string, degrees = true): number {
  const toks = tokenize(src);
  if (!toks.length) throw new CalcError(t('Escreva uma conta.'));
  let i = 0;
  const peek = () => toks[i];
  // Descida recursiva: soma > produto > sinal > potência > posfixo > átomo.
  function expr(): number {
    let v = term();
    for (let p = peek(); p?.t === 'op' && (p.v === '+' || p.v === '-'); p = peek()) {
      i++;
      v = p.v === '+' ? v + term() : v - term();
    }
    return v;
  }
  function term(): number {
    let v = unary();
    for (;;) {
      const p = peek();
      if (p?.t === 'op' && (p.v === '*' || p.v === '/')) {
        i++;
        const r = unary();
        if (p.v === '/' && r === 0) throw new CalcError(t('Divisão por zero.'));
        v = p.v === '*' ? v * r : v / r;
      } else if (p && (p.t === 'num' || p.t === '(' || p.t === 'fn')) {
        v *= power(); // multiplicação implícita: 2π, 3(4+1)
      } else return v;
    }
  }
  // -2^2 = -4, como no caderno: o sinal vale depois da potência.
  function unary(): number {
    const p = peek();
    if (p?.t === 'op' && (p.v === '-' || p.v === '+')) {
      i++;
      const v = unary();
      return p.v === '-' ? -v : v;
    }
    return power();
  }
  function power(): number {
    const base = postfix();
    const p = peek();
    if (p?.t === 'op' && p.v === '^') {
      i++;
      return Math.pow(base, unary());
    }
    return base;
  }
  function postfix(): number {
    let v = atom();
    for (let p = peek(); p?.t === 'op' && (p.v === '!' || p.v === '%'); p = peek()) {
      i++;
      v = p.v === '!' ? factorial(v) : v / 100;
    }
    return v;
  }
  function atom(): number {
    const p = toks[i++];
    if (!p) throw new CalcError(t('A conta terminou no meio.'));
    if (p.t === 'num') return p.v;
    if (p.t === '(') {
      const v = expr();
      if (toks[i++]?.t !== ')') throw new CalcError(t('Falta fechar um parêntese.'));
      return v;
    }
    if (p.t === 'fn') {
      const arg = peek()?.t === '(' ? atom() : postfix();
      return FNS[p.v]!(arg, degrees);
    }
    throw new CalcError(t('A conta tem um sinal no lugar errado.'));
  }
  const v = expr();
  if (i < toks.length) throw new CalcError(toks[i]!.t === ')' ? t('Tem um parêntese fechando sem ter aberto.') : t('A conta tem um sinal no lugar errado.'));
  if (Number.isNaN(v)) throw new CalcError(t('Essa conta não tem resultado nos números reais.'));
  return v;
}

/**
 * Resultado no jeito brasileiro: vírgula decimal, sem lixo de arredondamento.
 * Fica com vírgula em todos os idiomas de propósito: o resultado volta para o campo da conta e
 * ui/Calculator.tsx tira os pontos dele (r.replace(/\./g, '')); com ponto decimal, 0.3 viraria 03.
 */
export function formatNumber(v: number): string {
  if (!Number.isFinite(v)) return v > 0 ? t('infinito') : '-' + t('infinito');
  if (v !== 0 && (Math.abs(v) >= 1e15 || Math.abs(v) < 1e-9)) return v.toExponential(6).replace('.', ',');
  const r = Number(v.toPrecision(12));
  return r.toLocaleString('pt-BR', { maximumFractionDigits: 10, useGrouping: false });
}
