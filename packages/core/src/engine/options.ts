import { unifySymbols } from './answerText';
import { sameReaction } from './reactions';
import { normalizeText } from './text';

/**
 * Alternativas que valem a mesma coisa escritas de outro jeito: "7 + 2·(-1)" e "7 + (3-1)·(-1)",
 * "a1 + 5r" e "a1 + (6-1)r". Compara o valor, trocando cada letra por números; o que não é conta fica de fora.
 */

/** Aqui o jeito de escrever é a própria pergunta ("forma fatorada", "algarismos significativos"). */
const ASKS_FORM = /algarismo|significativ|casas? decima|arredond|nota[çc][ãa]o|fator(?:ad|a[çc]|e\b|ar)|irredut|simplifi|m[íi]nimos termos|forma\s+(?:geral|can[ôo]nica|reduzida|expandida|decimal|percentual|de (?:fra|produto|pot|soma))|desenvolvid|expandid|propriedade|comutativ|associativ|distributiv|bin[áa]ri|matri[zc]/i;

type Token = { n: number } | { v: string } | { op: string };

function tokenize(raw: string): Token[] | null {
  // Texto, unidade composta, lista, intervalo ou milhar com ponto: não é conta para comparar.
  if (/[\p{L}]{3,}/u.test(raw.replace(/\\(?:[dt]?frac|cdot|times|div|left|right|pi)(?![a-zA-Z])/g, ' '))) return null;
  if (/[\d\w)]\s+(?:[aeoy]|e\/ou|ou)\s+[\d\w(]/i.test(raw)) return null;
  let s = unifySymbols(raw)
    .replace(/[₀-₉]/g, (c) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c)))
    .replace(/\{,\}/g, ',')
    .replace(/\\left|\\right|\\[,;:! ]|\$/g, ' ')
    .replace(/\\(?:cdot|times)(?![a-zA-Z])/g, '*')
    .replace(/\\div(?![a-zA-Z])|÷/g, '/')
    .replace(/\\pi(?![a-zA-Z])/g, 'π')
    .replace(/(\d)\s+x\s+(?=[\d(-])/gi, '$1*')
    .replace(/_\{?([a-zA-Z0-9]{1,3})\}?/g, '_$1');
  for (let i = 0; i < 4 && /\\[dt]?frac/.test(s); i++) s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '(($1)/($2))');
  s = s.replace(/\^\{([^{}]*)\}/g, '^($1)').replace(/[[{]/g, '(').replace(/[\]}]/g, ')').trim().replace(/[.;]$/, '');
  if (/\\|[^\p{L}\d\s+\-*/^().,_]/u.test(s)) return null;
  if (/\d\.\d{3}(?!\d)|(?:^|[^\d.,_\p{L}])0\d|^\d+\s*-\s*\d+(?:\s*\p{L}*)?$|\d\s+\d/u.test(s)) return null;
  const out: Token[] = [];
  const re = /\s*(?:(\d+(?:[.,]\d+)?)|(\p{L}(?:_[a-zA-Z0-9]{1,3}|\d+)?)|([+\-*/^()]))/uy;
  let at = 0;
  s = s.trimEnd();
  while (at < s.length) {
    re.lastIndex = at;
    const m = re.exec(s);
    if (!m) return null;
    at = re.lastIndex;
    out.push(m[1] ? { n: Number(m[1].replace(',', '.')) } : m[2] ? { v: m[2].replace('_', '') } : { op: m[3]! });
  }
  return out.length ? out : null;
}

/** Número fixo para cada letra, diferente em cada rodada. */
function sample(name: string, round: number): number {
  if (name === 'π') return Math.PI;
  let h = 7 + round * 131;
  for (const c of name) h = (h * 31 + c.codePointAt(0)!) % 9973;
  return 1.3 + (h % 997) / 211;
}

function evaluate(tokens: Token[], round: number): number | null {
  let i = 0;
  const op = () => (tokens[i] && 'op' in tokens[i]! ? (tokens[i] as { op: string }).op : null);
  const fail = Number.NaN;
  const sum = (): number => {
    let v = product();
    for (let o = op(); o === '+' || o === '-'; o = op()) {
      i++;
      const w = product();
      v = o === '+' ? v + w : v - w;
    }
    return v;
  };
  const product = (): number => {
    let v = signed();
    while (i < tokens.length) {
      const o = op();
      if (o === '*' || o === '/') {
        i++;
        const w = signed();
        v = o === '*' ? v * w : v / w;
      } else if (o === '(' || o === null) v *= power(); // 5r, 2(x+1)
      else break;
    }
    return v;
  };
  const signed = (): number => {
    const o = op();
    if (o === '-' || o === '+') {
      i++;
      const v = signed();
      return o === '-' ? -v : v;
    }
    return power();
  };
  const power = (): number => {
    const v = atom();
    if (op() !== '^') return v;
    i++;
    return v ** signed();
  };
  const atom = (): number => {
    const t = tokens[i++];
    if (!t) return fail;
    if ('n' in t) return t.n;
    if ('v' in t) return sample(t.v, round);
    if (t.op !== '(') return fail;
    const v = sum();
    if (op() !== ')') return fail;
    i++;
    return v;
  };
  const v = sum();
  return i === tokens.length && Number.isFinite(v) ? v : null;
}

interface Expression { name: string; values: number[] }

function expression(option: string): Expression | null {
  const sides = option.split('=');
  if (sides.length > 2) return null;
  const tokens = tokenize(sides.at(-1)!);
  // Só letras ("AB", "CO") pode ser nome, segmento ou fórmula química, onde a ordem importa.
  if (!tokens || !tokens.some((t) => 'n' in t || ('op' in t && t.op !== '(' && t.op !== ')'))) return null;
  const values = [0, 1, 2].map((r) => evaluate(tokens, r));
  if (values.some((v) => v == null)) return null;
  return { name: sides.length === 2 ? sides[0]!.replace(/[\s${}_\\]/g, '') : '', values: values as number[] };
}

/** As duas alternativas são a mesma conta ou o mesmo valor? Na dúvida, não. */
export function sameExpression(a: string, b: string): boolean {
  const x = expression(a);
  const y = expression(b);
  if (!x || !y || (x.name && y.name && x.name !== y.name)) return false;
  return x.values.every((v, k) => Math.abs(v - y.values[k]!) <= 1e-9 * Math.max(Math.abs(v), Math.abs(y.values[k]!)));
}

/** "3, 7, 11, 15, ..." → [3, 7, 11, 15]. Só números inteiros, com pelo menos três termos. */
function sequence(option: string): number[] | null {
  const s = unifySymbols(option).replace(/\$|\\ldots|\\dots|\.{2,}|…|[(){}\\]/g, ' ').trim().replace(/[,;.\s]+$/, '');
  const parts = s.split(/\s*[,;]\s*/);
  return parts.length >= 3 && parts.every((p) => /^-?\d+$/.test(p.trim())) ? parts.map(Number) : null;
}

/**
 * "Qual das sequências é uma PA?": quais alternativas servem (5, 5, 5, 5 também é PA). Vazio quando a
 * pergunta não é essa ou pede mais alguma coisa (razão, crescente…).
 */
function progressionOptions(prompt: string, options: string[]): number[] {
  const pa = /\bPA\b|progress(?:ão|ao|ões|oes) aritm/i.test(prompt);
  const pg = /\bPG\b|progress(?:ão|ao|ões|oes) geom/i.test(prompt);
  if (pa === pg || !/\b(?:qual|quais|marque|assinale|identifique|escolha|indique)\b/i.test(prompt)) return [];
  if (/raz[ãa]o|crescente|constante|primeiro|termo|soma|\d/i.test(prompt)) return [];
  const negative = /\b(?:n[ãa]o|exceto|incorret[ao])\b/i.test(prompt);
  return options.flatMap((o, i) => {
    const s = sequence(o);
    if (!s) return [];
    const fits = pa ? s.every((v, k) => k < 2 || v - s[k - 1]! === s[1]! - s[0]!) : s.every((v) => v !== 0) && s.every((v, k) => k < 2 || v * s[0]! === s[k - 1]! * s[1]!);
    return fits !== negative ? [i] : [];
  });
}

/** A alternativa `i`, que não é a do gabarito, também está certa? Vale para conta equivalente e para PA/PG. */
export function alsoCorrect(prompt: string, options: string[], correct: number[], i: number): boolean {
  if (correct.includes(i)) return false;
  if (progressionOptions(prompt, options).includes(i)) return true;
  // Equação com todos os coeficientes dobrados também está balanceada, a não ser que peçam os menores.
  if (!/menor(?:es)?\b|m[íi]nim/i.test(prompt) && correct.some((c) => sameReaction(options[c]!, options[i]!))) return true;
  return !ASKS_FORM.test(prompt) && correct.some((c) => sameExpression(options[c]!, options[i]!));
}

/** Mais de uma alternativa serve: a questão marcaria uma resposta certa como errada. */
export function hasTwoAnswers(prompt: string, options: string[], correct: number[]): boolean {
  return options.some((_, i) => alsoCorrect(prompt, options, correct, i));
}

/** "azul-violeta e vermelho" e "vermelho e azul-violeta" dizem a mesma coisa. Com número, a ordem pode importar. */
export function sameList(a: string, b: string): boolean {
  if (/\d/.test(a + b)) return false;
  const key = (s: string) => normalizeText(s.replace(/[\u2010\u2011]/g, '-')).split(/\s*[,;]\s*(?:e\s+)?|\s+e\s+/).filter(Boolean).sort().join('|');
  return key(a) === key(b);
}
