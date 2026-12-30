import type { Figure } from '../domain/figure';
import type { Question } from '../domain/types';
import { stripAccents } from '../engine/text';
import { parseFigure } from './figure';
import { figureProblem, flatStatement } from './figureCheck';

/**
 * A IA às vezes não manda imagem nenhuma. Quando o enunciado já traz as medidas ("catetos de 6 cm e 8 cm"),
 * o app monta o desenho sozinho, sem outro pedido de IA. Só vale se `figureProblem` refizer a conta e chegar
 * no gabarito; na dúvida, a questão fica sem imagem.
 */

const N = String.raw`(\d+(?:,\d+|\.\d{1,2}(?!\d))?)`;
const UNIT = String.raw`(?:\s*(km|dm|cm|mm|m|quilometros?|decimetros?|centimetros?|milimetros?|metros?)(?![\p{L}\d²³^/]))?`;
const SYMBOL: Record<string, string> = { q: 'km', d: 'dm', c: 'cm', me: 'm', mi: 'mm' };
const symbolOf = (u: string) => (u.length <= 2 ? u : (SYMBOL[u.slice(0, 2)] ?? SYMBOL[u[0]!]!));
const value = (s: string) => Number(s.replace(',', '.'));
/** Até a medida, sem trocar de frase nem passar por outro número ou pela palavra proibida. */
const upTo = (max: number, not = '') => `(?:${not ? `(?!${not})` : ''}[^.?!;\\d]){0,${max}}?`;

function rightTriangle(s: string): unknown {
  if (!/cateto|hipotenusa/.test(s)) return null;
  const legs = new RegExp(`catetos${upTo(30, 'hipotenusa')}${N}${UNIT}\\s*(?:e|and|y)\\s*${N}`, 'u').exec(s);
  if (legs) return { kind: 'right_triangle', legs: [value(legs[1]!), value(legs[3]!)], hyp: null };
  const leg = new RegExp(`cateto${upTo(30, 'hipotenusa')}${N}`, 'u').exec(s);
  const hyp = new RegExp(`hipotenusa${upTo(30, 'cateto')}${N}`, 'u').exec(s);
  return leg && hyp ? { kind: 'right_triangle', legs: [value(leg[1]!), null], hyp: value(hyp[1]!) } : null;
}

function rectangle(s: string, all: number[]): unknown {
  if (/triangul|paralelepiped|prisma|piramide|volume|cilindr/.test(s)) return null;
  if (all.length === 1) {
    const side = new RegExp(`(?<!ao )quadrad[oa]${upTo(30)}(?:lado|lados)${upTo(20)}${N}`, 'u').exec(s);
    return side ? { kind: 'rectangle', width: value(side[1]!), height: value(side[1]!) } : null;
  }
  if (all.length !== 2 || !/retangul/.test(s)) return null;
  const up = new RegExp(`altura${upTo(15)}${N}`, 'u').exec(s) ?? new RegExp(`largura${upTo(15)}${N}`, 'u').exec(s);
  // "8 m de comprimento por 5 m de largura": sem saber qual é qual, vale a ordem em que se escreve.
  const height = up && !/\d[^,;]{0,12} de (?:altura|largura)/.test(s) ? value(up[1]!) : all[1]!;
  return { kind: 'rectangle', width: height === all[1] ? all[0] : all[1], height };
}

function circle(s: string, all: number[]): unknown {
  if (all.length !== 1 || !/circul|circunferencia/.test(s) || /esfera|cilindr|cone|setor|volume/.test(s)) return null;
  const m = new RegExp(`(raio|diametro)${upTo(20)}${N}`, 'u').exec(s) ?? null;
  return m ? { kind: 'circle', [m[1] === 'raio' ? 'radius' : 'diameter']: value(m[2]!) } : null;
}

function angles(s: string, all: number[]): unknown {
  const given = [...s.matchAll(new RegExp(`${N}\\s*(?:°|graus)`, 'gu'))].map((m) => value(m[1]!));
  return /triangul/.test(s) && given.length === 2 && all.length === 2 ? { kind: 'angles', values: [given[0], given[1], null] } : null;
}

function circuit(s: string, all: number[]): unknown {
  const series = /em serie/.test(s);
  if (!/resist/.test(s) || series === /em paralelo/.test(s)) return null;
  const read = (unit: string) => [...s.matchAll(new RegExp(`${N}\\s*(?:${unit})(?![\\p{L}\\d])`, 'gu'))].map((m) => value(m[1]!));
  // "resistores de 4, 6 e 2 Ω": a unidade só no fim deixa número sobrando, e aí não vale.
  const [ohms, volts] = [read('Ω|ω|ohms?'), read('v|volts?')];
  return ohms.length >= 2 && volts.length <= 1 && ohms.length + volts.length === all.length ? { kind: 'circuit', mode: series ? 'series' : 'parallel', ohms, volts: volts[0] ?? null } : null;
}

/** "4x + 7" ou "x^2 - 4x + 3" em { a, b, c }. Com qualquer outra coisa na conta (barra, outra letra), null. */
function polynomial(text: string): { a: number; b: number; c: number } | null {
  const out: Record<string, number> = {};
  const rest = text.replace(/\s+/g, '').replace(/([+-]?)(\d+(?:,\d+)?)?(x\^\{?2\}?|x)?/g, (m, sign: string, n?: string, x?: string) => {
    if (!n && !x) return m;
    const key = !x ? 'c' : x === 'x' ? 'b' : 'a';
    if (key in out) return '?'; // "2x + 3x": o app não simplifica
    out[key] = (sign === '-' ? -1 : 1) * (n ? value(n) : 1);
    return '';
  });
  return rest || !(out['a'] || out['b']) ? null : { a: out['a'] ?? 0, b: out['b'] ?? 0, c: out['c'] ?? 0 };
}

/** Reta ou parábola: pela fórmula ("y = 4x + 7") ou pela reta que passa por dois pontos. */
function graph(s: string): unknown {
  const laws = [...s.matchAll(/(?:\by|\bf\s*\(\s*x\s*\))\s*=\s*((?:\d+,\d|[-+\d\s]|x\^\{?2\}?|x)+)(.?)/g)];
  if (laws.length > 1) return null;
  if (laws.length) {
    const [, law, next] = laws[0]!;
    const f = /^[.,;:?!)]?$/.test(next!) || (/\s$/.test(law!) && /[a-z(]/.test(next!)) ? polynomial(law!) : null;
    return f && { kind: 'graph', ...f };
  }
  const points = [...s.matchAll(/\(\s*(-?\d+)\s*[,;]\s*(-?\d+)\s*\)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
  if (points.length !== 2 || !/\bretas?\b|\bline\b|\brecta\b/.test(s)) return null;
  const [[x1, y1], [x2, y2]] = points as [readonly [number, number], readonly [number, number]];
  const b = (y2 - y1) / (x2 - x1);
  return Number.isFinite(b) ? { kind: 'graph', a: 0, b, c: y1 - b * x1 } : null;
}

/** O desenho que o próprio enunciado descreve, já conferido com o gabarito, ou null. */
export function figureFromStatement(q: Question, lesson = ''): Figure | null {
  // π = 3,14 e "duas casas decimais" não são medidas da figura.
  const s = stripAccents(flatStatement(q)).toLowerCase().replace(/\{\{\d+\}\}/g, ' ').replace(/(?:π|\\?pi)\s*(?:=|≈|\\approx|por|como|igual a)\s*\d+(?:[.,]\d+)?/g, ' ').replace(/\s+/g, ' ');
  if (/\d\.\d{3}(?!\d)/.test(s)) return null;
  const measures = [...s.matchAll(new RegExp(`${N}${UNIT}`, 'gu'))];
  const all = measures.map((m) => value(m[1]!));
  const units = [...new Set(measures.flatMap((m) => (m[2] ? [symbolOf(m[2])] : [])))];
  if (!all.length || all.length > 4 || units.length > 1) return null;
  const unit = units[0] ? { unit: units[0] } : {};
  const flat = all.length <= 2 ? (rightTriangle(s) ?? rectangle(s, all) ?? circle(s, all)) : null;
  const raw = flat ? { ...(flat as object), ...unit } : (angles(s, all) ?? circuit(s, all) ?? (units.length ? null : graph(s)));
  const figure = parseFigure(raw);
  return figure && !figureProblem(figure, q, lesson) ? figure : null;
}

/** Com 3 imagens a lição já tem variedade; mais que isso, seriam triângulos repetidos. */
const MAX_FIGURES = 3;

/** Completa as imagens que a IA não mandou, sem repetir o mesmo desenho. */
export function addMissingFigures(questions: Question[], lesson = ''): Question[] {
  const seen = new Set(questions.flatMap((q) => (q.figure ? [JSON.stringify(q.figure)] : [])));
  let count = questions.filter((q) => q.figure).length;
  return questions.map((q) => {
    if (q.figure || count >= MAX_FIGURES) return q;
    const figure = figureFromStatement(q, lesson);
    if (!figure || seen.has(JSON.stringify(figure))) return q;
    seen.add(JSON.stringify(figure));
    count++;
    return { ...q, figure };
  });
}
