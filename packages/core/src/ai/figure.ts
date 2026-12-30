import type { Figure } from '../domain/figure';
import { cleanMd } from './generate';
import { normalizeText } from '../engine/text';

/**
 * Lê e descreve as imagens das questões. `parseFigure` só aceita figura que existe de verdade (triângulo que
 * fecha, anos em ordem, camadas certas do átomo). Também roda na tela, porque a trilha pode vir de outra pessoa.
 */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max: number): string => (typeof v === 'string' ? cleanMd(v).replace(/[$*_`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : '');
/** Nome inteiro: comprido demais vira vazio (figura recusada), em vez de aparecer cortado. */
const label = (v: unknown, max: number): string => { const s = text(typeof v === 'number' ? String(v) : v, 200); return s.length > max ? '' : s; };
const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^-?\d+(?:[.,]\d+)?$/.test(v.trim()) ? Number(v.trim().replace(',', '.')) : Number.NaN;
  return Number.isFinite(n) && Math.abs(n) < 1e9 ? n : null;
};
const positive = (v: unknown): number | null => { const n = num(v); return n != null && n > 0 ? n : null; };
const unitOf = (o: Obj) => (text(o['unit'], 12) ? { unit: text(o['unit'], 12) } : {});
const unique = (xs: string[]) => new Set(xs.map((x) => normalizeText(x))).size === xs.length;

/** Os 20 primeiros elementos, na ordem: símbolo e nome em português, inglês e espanhol. */
export const ELEMENTS: [string, ...string[]][] = [
  ['H', 'hidrogênio', 'hydrogen', 'hidrógeno'], ['He', 'hélio', 'helium', 'helio'], ['Li', 'lítio', 'lithium', 'litio'], ['Be', 'berílio', 'beryllium', 'berilio'], ['B', 'boro', 'boron'],
  ['C', 'carbono', 'carbon'], ['N', 'nitrogênio', 'nitrogen', 'nitrógeno'], ['O', 'oxigênio', 'oxygen', 'oxígeno'], ['F', 'flúor', 'fluorine'], ['Ne', 'neônio', 'neon', 'neón'],
  ['Na', 'sódio', 'sodium', 'sodio'], ['Mg', 'magnésio', 'magnesium', 'magnesio'], ['Al', 'alumínio', 'aluminum', 'aluminium', 'aluminio'], ['Si', 'silício', 'silicon', 'silicio'], ['P', 'fósforo', 'phosphorus'],
  ['S', 'enxofre', 'sulfur', 'azufre'], ['Cl', 'cloro', 'chlorine'], ['Ar', 'argônio', 'argon', 'argón'], ['K', 'potássio', 'potassium', 'potasio'], ['Ca', 'cálcio', 'calcium', 'calcio'],
];
/** Distribuição em camadas: 2, 8, 8, 2 (vale até o cálcio). */
export function shellsOf(z: number): number[] {
  const out: number[] = [];
  for (const max of [2, 8, 8, 2]) if (z > 0) { out.push(Math.min(max, z)); z -= max; }
  return out;
}

/** O lado que falta no triângulo retângulo, ou null se os dados não fecham. */
export function rightTriangleSides(f: Extract<Figure, { kind: 'right_triangle' }>): [number, number, number] | null {
  const [a, b] = f.legs;
  const h = f.hyp;
  if (a != null && b != null) {
    const c = Math.hypot(a, b);
    return h == null || Math.abs(h - c) <= 0.006 * c ? [a, b, h ?? c] : null;
  }
  const leg = a ?? b;
  if (leg == null || h == null || h <= leg) return null;
  const other = Math.sqrt(h * h - leg * leg);
  return a == null ? [other, leg, h] : [leg, other, h];
}

/** Dados crus (da IA ou guardados) → figura que dá para desenhar. Qualquer coisa estranha vira null. */
export function parseFigure(v: unknown): Figure | null {
  if (!isObj(v)) return null;
  switch (v['kind']) {
    case 'chart': {
      const raw = Array.isArray(v['data']) ? v['data'] : [];
      const data = raw.map((x) => (Array.isArray(x) ? { label: label(x[0], 28), value: num(x[1]) } : isObj(x) ? { label: label(x['label'], 28), value: num(x['value']) } : { label: '', value: null }));
      if (data.length < 2 || data.length > 8 || data.some((d) => !d.label || d.value == null || d.value < 0) || !unique(data.map((d) => d.label))) return null;
      const top = Math.max(...data.map((d) => d.value!));
      const title = label(v['title'], 80);
      if (!top || !title) return null;
      return { kind: 'chart', style: v['style'] === 'line' ? 'line' : 'bars', title, ...unitOf(v), data: data as { label: string; value: number }[] };
    }
    case 'graph': {
      const a = num(v['a']) ?? 0;
      const b = num(v['b']) ?? 0;
      const c = num(v['c']) ?? 0;
      if ((!a && !b) || [a, b, c].some((x) => Math.abs(x) > 20)) return null;
      const f: Figure = { kind: 'graph', a, b, c };
      // O que importa (raízes, vértice, corte no eixo y) tem que caber numa malha que dê para ler.
      return graphKeyPoints(f).every(([x, y]) => Math.abs(x) <= 10 && Math.abs(y) <= 12) ? f : null;
    }
    case 'right_triangle': {
      const legs = Array.isArray(v['legs']) ? v['legs'] : [];
      const f: Figure = { kind: 'right_triangle', legs: [positive(legs[0]), positive(legs[1])], hyp: positive(v['hyp']), ...unitOf(v) };
      const s = rightTriangleSides(f);
      return s && Math.max(s[0], s[1]) / Math.min(s[0], s[1]) <= 6 ? f : null;
    }
    case 'angles': {
      const xs = (Array.isArray(v['values']) ? v['values'] : []).map(positive);
      const known = xs.filter((x): x is number => x != null);
      const sum = known.reduce((n, x) => n + x, 0);
      if (xs.length !== 3 || known.length < 2 || (known.length === 3 ? Math.abs(sum - 180) > 1e-6 : sum > 165) || known.some((x) => x < 15)) return null;
      return { kind: 'angles', values: xs as [number | null, number | null, number | null] };
    }
    case 'rectangle': {
      const width = positive(v['width']);
      const height = positive(v['height']);
      return width && height && Math.max(width, height) / Math.min(width, height) <= 8 ? { kind: 'rectangle', width, height, ...unitOf(v) } : null;
    }
    case 'circle': {
      const radius = positive(v['radius']);
      const diameter = positive(v['diameter']);
      // Só uma das medidas: com as duas, a conta mais comum já viria pronta.
      if (!radius === !diameter) return null;
      return { kind: 'circle', ...(radius ? { radius } : { diameter: diameter! }), ...unitOf(v) };
    }
    case 'fraction': {
      const total = num(v['total']);
      const filled = num(v['filled']);
      return total != null && filled != null && Number.isInteger(total) && Number.isInteger(filled) && total >= 2 && total <= 12 && filled >= 1 && filled < total ? { kind: 'fraction', total, filled } : null;
    }
    case 'number_line': {
      const from = num(v['from']);
      const to = num(v['to']);
      const points = (Array.isArray(v['points']) ? v['points'] : []).map((x) => (Array.isArray(x) ? { label: label(x[0], 3), value: num(x[1]) } : isObj(x) ? { label: label(x['label'], 3), value: num(x['value']) } : { label: '', value: null }));
      if (from == null || to == null || !Number.isInteger(from) || !Number.isInteger(to) || to - from < 3 || to - from > 20) return null;
      if (!points.length || points.length > 5 || points.some((p) => !p.label || p.value == null || p.value < from || p.value > to || !Number.isInteger(p.value * 2)) || !unique(points.map((p) => p.label)) || new Set(points.map((p) => p.value)).size !== points.length) return null;
      return { kind: 'number_line', from, to, points: points as { label: string; value: number }[] };
    }
    case 'circuit': {
      const ohms = (Array.isArray(v['ohms']) ? v['ohms'] : []).map(positive);
      if (!ohms.length || ohms.length > 3 || ohms.some((x) => x == null)) return null;
      return { kind: 'circuit', mode: v['mode'] === 'parallel' && ohms.length > 1 ? 'parallel' : 'series', volts: positive(v['volts']), ohms: ohms as number[] };
    }
    case 'forces': {
      const right = num(v['right']) ?? 0;
      const left = num(v['left']) ?? 0;
      return right >= 0 && left >= 0 && right + left > 0 ? { kind: 'forces', right, left, mass: positive(v['mass']) } : null;
    }
    case 'chain': {
      const items = (Array.isArray(v['items']) ? v['items'] : []).map((x) => label(x, 32));
      const hide = num(v['hide']);
      if (items.length < 3 || items.length > 6 || items.some((x) => !x || x === '?') || !unique(items)) return null;
      if (hide != null && (!Number.isInteger(hide) || hide < 0 || hide >= items.length)) return null;
      return { kind: 'chain', loop: v['loop'] === true, items, hide };
    }
    case 'timeline': {
      const events = (Array.isArray(v['events']) ? v['events'] : []).map((x) => (Array.isArray(x) ? { year: num(x[0]), text: label(x[1], 60) } : isObj(x) ? { year: num(x['year']), text: label(x['text'], 60) } : { year: null, text: '' }));
      const hide = num(v['hide']);
      if (events.length < 3 || events.length > 6 || events.some((e, i) => e.year == null || !Number.isInteger(e.year) || !e.text || (i > 0 && e.year <= events[i - 1]!.year!)) || !unique(events.map((e) => e.text))) return null;
      if (hide == null || !Number.isInteger(hide) || hide < 0 || hide >= events.length) return null;
      return { kind: 'timeline', events: events as { year: number; text: string }[], hide, hideYear: v['hideYear'] === true };
    }
    case 'atom': {
      const symbol = text(v['symbol'], 2);
      const z = ELEMENTS.findIndex((e) => e[0] === symbol) + 1;
      if (!z) return null;
      const shells = shellsOf(z);
      const given = Array.isArray(v['shells']) ? v['shells'].map(num) : shells;
      return given.length === shells.length && given.every((x, i) => x === shells[i]) ? { kind: 'atom', symbol, shells, hideName: v['hideName'] === true } : null;
    }
    default:
      return null;
  }
}

/** Raízes, vértice e corte no eixo y de y = ax² + bx + c. */
export function graphKeyPoints(f: Extract<Figure, { kind: 'graph' }>): [number, number][] {
  const out: [number, number][] = [[0, f.c]];
  for (const x of graphRoots(f)) out.push([x, 0]);
  if (f.a) out.push(graphVertex(f));
  return out;
}
export const graphVertex = (f: { a: number; b: number; c: number }): [number, number] => { const x = -f.b / (2 * f.a) || 0; return [x, f.a * x * x + f.b * x + f.c]; };
export function graphRoots({ a, b, c }: { a: number; b: number; c: number }): number[] {
  if (!a) return [-c / b || 0];
  const d = b * b - 4 * a * c;
  if (d < 0) return [];
  const r = Math.sqrt(d);
  return [...new Set([(-b - r) / (2 * a) || 0, (-b + r) / (2 * a) || 0])].sort((x, y) => x - y);
}

/** Pedaço do plano que aparece na tela: em volta dos pontos que importam, com folga. */
export function graphWindow(f: Extract<Figure, { kind: 'graph' }>): { x: [number, number]; y: [number, number] } {
  const pts = graphKeyPoints(f);
  const xs = [0, ...pts.map((p) => p[0])];
  const ys = [0, ...pts.map((p) => p[1])];
  const x: [number, number] = [Math.floor(Math.min(...xs)) - 2, Math.ceil(Math.max(...xs)) + 2];
  const y: [number, number] = [Math.floor(Math.min(...ys)) - 2, Math.ceil(Math.max(...ys)) + 2];
  // Parábola: abre pelo menos 4 quadrados depois do vértice, senão parece uma linha torta.
  if (f.a > 0) y[1] = Math.max(y[1], Math.ceil(graphVertex(f)[1]) + 4);
  if (f.a < 0) y[0] = Math.min(y[0], Math.floor(graphVertex(f)[1]) - 4);
  return { x, y };
}

// ── Descrição em texto ───────────────────────────────────────────────────────

/** Frases da descrição. A tela traduz pela mesma chave (apps/desktop/src/lib/figureText.ts). */
export const FIGURE_PHRASES = [
  'Gráfico de barras: {titulo}. {dados}.',
  'Gráfico de linha: {titulo}. {dados}.',
  'Gráfico de uma reta que passa pelos pontos {pontos}.',
  'Gráfico de uma parábola que passa pelos pontos {pontos}.',
  'Triângulo retângulo com catetos {a} e {b} e hipotenusa {c}.',
  'Triângulo com ângulos {a}, {b} e {c}.',
  'Retângulo com base {a} e altura {b}.',
  'Círculo com raio {a}.',
  'Círculo com diâmetro {a}.',
  'Figura dividida em {a} partes iguais, com {b} pintadas.',
  'Reta numérica de {a} a {b}, com os pontos {pontos}.',
  'Circuito com os resistores {a} em série.',
  'Circuito com os resistores {a} em paralelo.',
  'Circuito com um resistor de {a}.',
  'A fonte é de {a}.',
  'Bloco puxado para a direita com {a} e para a esquerda com {b}.',
  'A massa é {a}.',
  'Esquema: {itens}.',
  'Ciclo: {itens}, e volta ao começo.',
  'Linha do tempo: {itens}.',
  'Átomo de {a} com {b} elétrons nas camadas, de dentro para fora.',
  'Átomo sem nome com {b} elétrons nas camadas, de dentro para fora.',
] as const;
export type FigurePhrase = (typeof FIGURE_PHRASES)[number];

const ptNumber = (n: number) => String(+n.toFixed(2)).replace('.', ',');
const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');

/**
 * O que a figura mostra, em palavras: para leitor de tela, para o tutor e para quem revisa a questão reportada.
 * Nunca conta o que está escondido. Pontos do gráfico são lidos na malha, sem dizer "raiz" ou "vértice".
 */
export function describeFigure(f: Figure, say: (key: FigurePhrase, vars: Record<string, string>) => string = fill, n: (x: number) => string = ptNumber): string {
  const m = (v: number | null, unit?: string) => (v == null ? '?' : `${n(v)}${unit ? (unit === '°' ? unit : ` ${unit}`) : ''}`);
  switch (f.kind) {
    case 'chart':
      return say(f.style === 'line' ? 'Gráfico de linha: {titulo}. {dados}.' : 'Gráfico de barras: {titulo}. {dados}.', { titulo: f.title, dados: f.data.map((d) => `${d.label}: ${m(d.value, f.unit)}`).join('; ') });
    case 'graph': {
      const xs = f.a ? [-1, 0, 1].map((d) => Math.round(graphVertex(f)[0]) + d) : [0, 1];
      const pontos = xs.map((x) => `(${n(x)}; ${n(f.a * x * x + f.b * x + f.c)})`).join(', ');
      return say(f.a ? 'Gráfico de uma parábola que passa pelos pontos {pontos}.' : 'Gráfico de uma reta que passa pelos pontos {pontos}.', { pontos });
    }
    case 'right_triangle':
      return say('Triângulo retângulo com catetos {a} e {b} e hipotenusa {c}.', { a: m(f.legs[0], f.unit), b: m(f.legs[1], f.unit), c: m(f.hyp, f.unit) });
    case 'angles':
      return say('Triângulo com ângulos {a}, {b} e {c}.', { a: m(f.values[0], '°'), b: m(f.values[1], '°'), c: m(f.values[2], '°') });
    case 'rectangle':
      return say('Retângulo com base {a} e altura {b}.', { a: m(f.width, f.unit), b: m(f.height, f.unit) });
    case 'circle':
      return f.radius ? say('Círculo com raio {a}.', { a: m(f.radius, f.unit) }) : say('Círculo com diâmetro {a}.', { a: m(f.diameter!, f.unit) });
    case 'fraction':
      return say('Figura dividida em {a} partes iguais, com {b} pintadas.', { a: n(f.total), b: n(f.filled) });
    case 'number_line':
      return say('Reta numérica de {a} a {b}, com os pontos {pontos}.', { a: n(f.from), b: n(f.to), pontos: f.points.map((p) => `${p.label} (${n(p.value)})`).join(', ') });
    case 'circuit': {
      const a = f.ohms.map((o) => `${n(o)} Ω`).join(', ');
      const base = f.ohms.length === 1 ? say('Circuito com um resistor de {a}.', { a }) : f.mode === 'series' ? say('Circuito com os resistores {a} em série.', { a }) : say('Circuito com os resistores {a} em paralelo.', { a });
      return f.volts ? `${base} ${say('A fonte é de {a}.', { a: `${n(f.volts)} V` })}` : base;
    }
    case 'forces': {
      const base = say('Bloco puxado para a direita com {a} e para a esquerda com {b}.', { a: `${n(f.right)} N`, b: `${n(f.left)} N` });
      return f.mass ? `${base} ${say('A massa é {a}.', { a: `${n(f.mass)} kg` })}` : base;
    }
    case 'chain': {
      const itens = f.items.map((x, i) => (i === f.hide ? '?' : x)).join(' → ');
      return f.loop ? say('Ciclo: {itens}, e volta ao começo.', { itens }) : say('Esquema: {itens}.', { itens });
    }
    case 'timeline':
      return say('Linha do tempo: {itens}.', { itens: f.events.map((e, i) => (i !== f.hide ? `${e.year}, ${e.text}` : f.hideYear ? `?, ${e.text}` : `${e.year}, ?`)).join('; ') });
    case 'atom':
      return f.hideName
        ? say('Átomo sem nome com {b} elétrons nas camadas, de dentro para fora.', { b: f.shells.join(', ') })
        : say('Átomo de {a} com {b} elétrons nas camadas, de dentro para fora.', { a: f.symbol, b: f.shells.join(', ') });
  }
}
