import type { Figure } from '../domain/figure';
import type { Question } from '../domain/types';
import { unifySymbols } from '../engine/answerText';
import { sameExpression } from '../engine/options';
import { normalizeText, stripAccents } from '../engine/text';
import { ELEMENTS, graphRoots, graphVertex, graphWindow, rightTriangleSides } from './figure';
import { numbersIn, taughtShare, trophicRanks } from './questionRules';

/**
 * A imagem só aparece quando o app consegue chegar sozinho na resposta usando os dados dela. Se a conta não
 * bate, ou se o app não sabe conferir, a figura sai; e a questão que dependia dela sai junto.
 * Sem outro pedido de IA. Na dúvida, não mostra.
 */

/** O que a figura diz que é a resposta: um destes números, ou este texto (qualquer um dos nomes). */
type Due = { numbers: number[] } | { names: string[] } | { formula: string } | { all: number[] };

const plain = (s: string) => stripAccents(unifySymbols(s)).toLowerCase();
/** A única pergunta do enunciado que casa com a lista. Nenhuma ou mais de uma: não dá para saber. */
function pick(said: string, asks: [RegExp, () => number | number[] | null][]): Due | null {
  const hits = asks.filter(([re]) => re.test(said));
  const v = hits.length === 1 ? hits[0]![1]() : null;
  return v == null ? null : { numbers: Array.isArray(v) ? v : [v] };
}
const word = (label: string) => new RegExp(`(?<![\\p{L}\\d])${plain(label).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'u');

const AREA = /\barea\b|superficie|surface/;
const AROUND = /perimetr|perimeter|contorno|circunferencia|circumference/;
const MOST = /\bmaior(?:es)?\b|\bmais\b|\bmaxim|\bhighest\b|\bmost\b|\blargest\b|\bmayor\b|\bmas\b/;
const LEAST = /\bmenor(?:es)?\b|\bmenos\b|\bminim|\blowest\b|\bleast\b|\bsmallest\b/;

function chartDue(f: Extract<Figure, { kind: 'chart' }>, said: string, textAnswer: boolean): Due | null {
  const values = f.data.map((d) => d.value);
  const named = f.data.filter((d) => word(d.label).test(said));
  const most = MOST.test(said);
  const least = LEAST.test(said);
  if (textAnswer) {
    // "Em que mês vendeu mais?": só com um vencedor, e sem "segundo maior", "aumento" ou "queda" no meio.
    if (/segund|terceir|second|third|tercer|aument|cresc|queda|caiu|dimin|increase|decrease|variac|entre/.test(said) || named.length || most === least) return null;
    const goal = most ? Math.max(...values) : Math.min(...values);
    const winners = f.data.filter((d) => d.value === goal);
    return winners.length === 1 ? { names: [winners[0]!.label] } : null;
  }
  const over = named.length >= 2 ? named.map((d) => d.value) : named.length === 0 ? values : null;
  const sum = over ? over.reduce((n, x) => n + x, 0) : null;
  if (/porcent|percent|proporc/.test(said)) {
    if (named.length === 2 && /aument|cresc|dimin|queda|caiu|reduz|increase|decrease|variac/.test(said)) return named[0]!.value ? { numbers: [Math.abs(((named[1]!.value - named[0]!.value) / named[0]!.value) * 100)] } : null;
    return named.length === 1 && /total|todo/.test(said) ? { numbers: [(named[0]!.value / values.reduce((n, x) => n + x, 0)) * 100] } : null;
  }
  const asks: [RegExp, () => number | null][] = [
    [/\bmedia\b|average|\bmean\b|promedio/, () => (sum == null ? null : sum / over!.length)],
    [/mediana|median\b/, () => { const s = [...values].sort((a, b) => a - b); return named.length ? null : (s[(s.length - 1) >> 1]! + s[s.length >> 1]!) / 2; }],
    [/\btotal\b|\bsoma\b|somad|somando|juntos|juntas|ao todo|altogether|in all|\bsuma\b/, () => sum],
    [/diferenca|difference|diferencia|\ba mais\b|\ba menos\b|quanto (?:aumentou|cresceu|caiu|diminuiu)|quant[oa]s? .{0,30}\ba (?:mais|menos)\b|how many more|cuant[oa]s .{0,20}mas/, () => (named.length === 2 ? Math.abs(named[0]!.value - named[1]!.value) : !named.length && most && least ? Math.max(...values) - Math.min(...values) : null)],
  ];
  if (asks.some(([re]) => re.test(said))) return pick(said, asks);
  return named.length === 1 && !most && !least ? { numbers: [named[0]!.value] } : null;
}

function graphDue(f: Extract<Figure, { kind: 'graph' }>, said: string, textAnswer: boolean): Due | null {
  const y = (x: number) => f.a * x * x + f.b * x + f.c;
  const at = [...said.matchAll(/\bf\s*\(\s*(-?\d+(?:[.,]\d+)?)\s*\)/g)].map((m) => Number(m[1]!.replace(',', '.')));
  const view = graphWindow(f);
  // Dá para ler na malha: cai num quadrado (ou no meio dele) e não fica fora do desenho.
  const readable = (...xs: number[]) => xs.every((v) => Math.abs(v * 2 - Math.round(v * 2)) < 1e-9);
  if (at.length) {
    const [x, v] = [at[0]!, y(at[0]!)];
    return at.length === 1 && readable(x, v) && x >= view.x[0] && x <= view.x[1] && v >= view.y[0] && v <= view.y[1] ? { numbers: [v] } : null;
  }
  const roots = graphRoots(f);
  const hits = [
    /\braiz|raizes|\bzeros?\b|eixo (?:x|das abscissas|horizontal)|\broots?\b|x-axis|x-intercept|eje x/.test(said) && 'roots',
    /vertice|vertex|ponto (?:mais|de) (?:alto|baixo|maximo|minimo)|(?:maximum|minimum) point/.test(said) && 'vertex',
    /valor (?:maximo|minimo)|(?:maximum|minimum) value/.test(said) && 'extreme',
    /eixo (?:y|das ordenadas|vertical)|coeficiente linear|termo independente|y-axis|y-intercept|eje y/.test(said) && 'cut',
    /coeficiente angular|inclinac|\bslope\b|pendiente/.test(said) && 'slope',
    /qual .{0,40}(?:funcao|lei|expressao|equacao|formula)|which .{0,40}(?:function|equation)|que .{0,30}(?:funcion|ecuacion)/.test(said) && textAnswer && 'formula',
  ].filter(Boolean);
  // Parábola para cima não tem máximo, e para baixo não tem mínimo.
  if (hits.length && f.a && /maxim|mais alto/.test(said) !== /minim|mais baixo/.test(said) && /maxim|mais alto/.test(said) !== f.a < 0) return null;
  // "Qual a função do gráfico que corta o eixo y em 3?": a pergunta é a fórmula.
  const ask = hits.includes('formula') ? 'formula' : hits.length === 1 ? hits[0] : null;
  switch (ask) {
    case 'roots': return !readable(...roots) ? null : roots.length === 1 ? { numbers: roots } : roots.length === 2 && textAnswer ? { all: roots } : null;
    case 'vertex': return f.a && textAnswer && readable(...graphVertex(f)) ? { all: graphVertex(f) } : null;
    case 'extreme': return f.a && readable(graphVertex(f)[1]) ? { numbers: [graphVertex(f)[1]] } : null;
    case 'cut': return readable(f.c) ? { numbers: [f.c] } : null;
    case 'slope': return f.a ? null : { numbers: [f.b] };
    case 'formula': return { formula: `(${f.a})*x^2+(${f.b})*x+(${f.c})` };
    default: return null;
  }
}

function due(f: Figure, said: string, textAnswer: boolean, answer: string): Due | null {
  switch (f.kind) {
    case 'chart': return chartDue(f, said, textAnswer);
    case 'graph': return graphDue(f, said, textAnswer);
    case 'right_triangle': {
      const s = rightTriangleSides(f)!;
      if (/angulo (?:agudo|alfa|beta|a|b|c|interno|x)\b|\bseno\b|cosseno|tangente|\bsen\b|\bcos\b|\btan\b|\btg\b|altura relativa|quadrad|square of/.test(said)) return null;
      if (AREA.test(said) || AROUND.test(said)) return pick(said, [[AREA, () => (s[0] * s[1]) / 2], [AROUND, () => s[0] + s[1] + s[2]]]);
      return f.legs[0] == null ? { numbers: [s[0]] } : f.legs[1] == null ? { numbers: [s[1]] } : f.hyp == null ? { numbers: [s[2]] } : null;
    }
    case 'angles':
      return /extern|exterior|suplement|complement|soma|\bsum\b|dobro|metade|bissetriz/.test(said) || !f.values.includes(null) ? null : { numbers: [180 - f.values.reduce<number>((n, x) => n + (x ?? 0), 0)] };
    case 'rectangle':
      return pick(said, [[AREA, () => f.width * f.height], [/perimetr|perimeter|contorno/, () => 2 * (f.width + f.height)], [/diagonal/, () => Math.hypot(f.width, f.height)]]);
    case 'circle': {
      const r = f.radius ?? f.diameter! / 2;
      // Cada livro usa um valor de π; o app aceita os três de sempre.
      const pi = [Math.PI, 3.14, 3.1416, 3.1, 3];
      if (AREA.test(said)) return { numbers: pi.map((p) => p * r * r) };
      if (/comprimento|perimetr|circumference|perimeter|longitud|contorno|uma volta/.test(said)) return { numbers: pi.map((p) => 2 * p * r) };
      return pick(said, f.radius ? [[/diametro|diameter/, () => 2 * r]] : [[/\braio\b|radius|\bradio\b/, () => r]]);
    }
    case 'fraction': {
      const rest = /\bnao\b|branc|sem cor|resta|falta|sobr|\bnot\b|unshaded|white|\bsin\b/.test(said);
      const part = (rest ? f.total - f.filled : f.filled) / f.total;
      return { numbers: /%|porcent|percent/.test(`${said} ${answer}`) ? [part * 100] : [part] };
    }
    case 'number_line': {
      const named = f.points.filter((p) => new RegExp(`(?<![\\p{L}])${p.label.toLowerCase()}(?![\\p{L}])`, 'u').test(said.replace(/\b(?:o|a|os|as|e|ao|na|no) (?=numero|reta|ponto|valor|distancia|figura|number|point)/g, '')));
      if (textAnswer) {
        const nums = numbersIn(said);
        const hits = f.points.filter((p) => nums.some((x) => Math.abs(x - p.value) < 1e-9));
        return hits.length === 1 && !/oposto|simetric|modulo|opposite|absolut/.test(said) ? { names: [hits[0]!.label] } : null;
      }
      if (/oposto|simetric|modulo|opposite|absolut|soma|produto|multiplic/.test(said)) return null;
      if (/distancia|distance/.test(said)) return named.length === 2 ? { numbers: [Math.abs(named[0]!.value - named[1]!.value)] } : f.points.length === 2 ? { numbers: [Math.abs(f.points[0]!.value - f.points[1]!.value)] } : null;
      return named.length === 1 ? { numbers: [named[0]!.value] } : f.points.length === 1 ? { numbers: [f.points[0]!.value] } : null;
    }
    case 'circuit': {
      const req = f.mode === 'series' ? f.ohms.reduce((n, x) => n + x, 0) : 1 / f.ohms.reduce((n, x) => n + 1 / x, 0);
      const v = f.volts;
      if (/\bcada\b|\bem r_?\d|no resistor|nos resistores|\beach\b|energia|kwh/.test(said) && !(f.ohms.length === 1)) return null;
      return pick(said, [
        [/equivalente|equivalent|resistencia total|total resistance/, () => req],
        [/corrente|\bcurrent\b|corriente|amper/, () => (v ? v / req : null)],
        [/potencia|\bpower\b|watt/, () => (v ? (v * v) / req : null)],
      ]);
    }
    case 'forces':
      return pick(said.replace(/forca resultante (?=.{0,60}acelera)/, ''), [[/resultante|net force|resultant|fuerza neta/, () => Math.abs(f.right - f.left)], [/acelera|acceler/, () => (f.mass ? Math.abs(f.right - f.left) / f.mass : null)]]);
    case 'chain': {
      if (f.hide != null) return { names: [f.items[f.hide]!] };
      // Cadeia alimentar inteira à mostra: "quem é o consumidor secundário?" tem lugar certo na fila.
      const ranks = trophicRanks(said);
      const n = ranks.length === 1 ? ranks[0]! : 0;
      return !f.loop && n && f.items[n - 1] ? { names: [f.items[n - 1]!] } : null;
    }
    case 'timeline': {
      const e = f.events[f.hide]!;
      return f.hideYear ? { numbers: [e.year] } : { names: [e.text] };
    }
    case 'atom': {
      if (f.hideName) return { names: ELEMENTS.find((x) => x[0] === f.symbol)! };
      const last = /valenc|ultima camada|camada mais externa|outer|ultima capa/.test(said);
      if (last) return { numbers: [f.shells.at(-1)!] };
      return pick(said, [
        [/quantas camadas|numero de camadas|quantos niveis|how many (?:shells|levels)|cuantas capas/, () => f.shells.length],
        [/numero atomico|protons|protones|atomic number|quantos eletrons|total de eletrons|how many electrons|cuantos electrones/, () => (/\bions?\b|\bcation|\banion|carga/.test(said) ? null : f.shells.reduce((n, x) => n + x, 0))],
      ]);
    }
  }
}

/** A resposta que o gabarito dá, em texto. Nos outros tipos o app não tem como conferir a figura. */
function keyAnswer(q: Question): { text: string; others: string[]; number: number | null; tolerance: number } | null {
  if (q.type === 'numeric') return { text: String(q.answer), others: [], number: q.answer, tolerance: q.tolerance ?? 0 };
  if (q.type === 'short_answer') return { text: q.accepted[0]!, others: [], number: null, tolerance: 0 };
  if (q.type === 'fill_blank' && q.blanks.length === 1) return { text: q.blanks[0]!.accepted[0]!, others: [], number: null, tolerance: 0 };
  if (q.type === 'multiple_choice' && q.correctOptionIds.length === 1) {
    const right = q.options.find((o) => o.id === q.correctOptionIds[0]);
    return right ? { text: right.text, others: q.options.filter((o) => o !== right).map((o) => o.text), number: null, tolerance: 0 } : null;
  }
  return null;
}

/** O valor escrito numa alternativa: "3/8" é a razão, "25π cm²" é o produto. Sem número, vazio. */
function valuesOf(text: string): number[] {
  const s = text.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '$1/$2').replace(/\$/g, '');
  const all = numbersIn(text);
  const frac = /(-?\d+)\s*\/\s*(\d+)/.exec(s);
  if (frac && Number(frac[2])) return [Number(frac[1]) / Number(frac[2])];
  const pi = /(-?\d+(?:[.,]\d+)?)\s*(?:\\cdot|·)?\s*(?:π|\\pi)/.exec(s);
  if (pi) return [Number(pi[1]!.replace(',', '.')) * Math.PI];
  const first = /-?\d+(?:[.,]\d+)*/.exec(unifySymbols(s).replace(/\{,\}/g, ','));
  return first ? all.filter((v) => numbersIn(first[0]).some((w) => Math.abs(v - w) < 1e-9)) : [];
}

/** Valor inteiro (ano, contagem, medida exata) tem que ser igual; só o quebrado aceita arredondamento. */
const near = (a: number, b: number, slack = 0) => Math.abs(a - b) <= (Math.abs(b - Math.round(b)) < 1e-9 ? 1e-6 : Math.max(slack, Math.abs(b) * 0.006, 1e-6));
/** Mesmo nome, sem contar artigo, maiúscula, acento e parênteses: "Sapo" e "O sapo (anfíbio)". */
function sameName(a: string, b: string): boolean {
  const x = normalizeText(a.replace(/[$*_`]/g, '')).replace(/\s*\([^)]*\)/g, '');
  const y = normalizeText(b.replace(/[$*_`]/g, '')).replace(/\s*\([^)]*\)/g, '');
  return !!x && x === y;
}

function fits(d: Due, text: string, number: number | null, tolerance: number): boolean {
  if ('names' in d) return d.names.some((n) => sameName(n, text));
  if ('formula' in d) return sameExpression(text.replace(/\$/g, '').replace(/^\s*(?:f\s*\(x\)|y)\s*=\s*/i, ''), d.formula);
  if ('all' in d) {
    // Todas as raízes, ou as duas coordenadas do vértice, na ordem em que se escreve.
    const got = [...unifySymbols(text).replace(/\{,\}/g, ',').matchAll(/-?\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(',', '.')));
    return got.length === d.all.length && got.every((x, i) => near(x, d.all[i]!));
  }
  return (number != null ? [number] : valuesOf(text)).some((v) => d.numbers.some((w) => near(v, w, tolerance)));
}

/** Medidas com unidade que a figura mostra: se o enunciado traz outra, um dos dois está errado. */
function shown(f: Figure): { unit: string; values: number[] }[] {
  const known = (xs: (number | null | undefined)[]) => xs.filter((x): x is number => x != null);
  switch (f.kind) {
    case 'right_triangle': return f.unit ? [{ unit: f.unit, values: known([...f.legs, f.hyp]) }] : [];
    case 'rectangle': return f.unit ? [{ unit: f.unit, values: [f.width, f.height] }] : [];
    case 'circle': return f.unit ? [{ unit: f.unit, values: known([f.radius, f.diameter]) }] : [];
    case 'angles': return [{ unit: '°', values: known(f.values) }];
    case 'circuit': return [{ unit: 'V', values: known([f.volts]) }, { unit: 'Ω', values: f.ohms }, { unit: 'ohms', values: f.ohms }];
    case 'forces': return [{ unit: 'N', values: [f.right, f.left] }, { unit: 'kg', values: known([f.mass]) }];
    default: return [];
  }
}

const statementOf = (q: Question): string => `${q.context ?? ''} ${q.type === 'fill_blank' ? `${q.prompt} ${q.template}` : q.prompt}`;
/** O enunciado sem LaTeX, com as medidas como se leem: "6\text{ cm}" vira "6 cm". */
export const flatStatement = (q: Question): string => unifySymbols(statementOf(q)).replace(/\\text\s*\{([^{}]*)\}/g, '$1').replace(/\\,|\\;|~|\$/g, ' ').replace(/\\Omega/g, 'Ω').replace(/\{,\}/g, ',').replace(/\^\s*\{?\\circ\}?/g, '°');

/** Por que esta figura não pode aparecer com esta questão, ou null se está tudo certo. `lesson` = texto da lição. */
export function figureProblem(f: Figure, q: Question, lesson = ''): string | null {
  const key = keyAnswer(q);
  if (!key) return 'neste tipo de questão o app não confere a imagem';
  const said = statementOf(q);
  const flat = flatStatement(q);
  for (const { unit, values } of shown(f)) {
    const re = new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*${unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d²³^/])`, 'gu');
    for (const m of flat.matchAll(re)) if (!values.some((v) => near(Number(m[1]!.replace(',', '.')), v))) return `o enunciado diz ${m[0].trim()} e a imagem mostra outra medida`;
  }
  // Esquema e linha do tempo são matéria: só com o que a lição ensinou.
  const taught = f.kind === 'chain' ? f.items : f.kind === 'timeline' ? f.events.map((e) => e.text) : [];
  if (lesson && taught.some((x) => taughtShare(x, lesson) < 0.5)) return 'a imagem mostra algo que a lição não ensinou';
  if (lesson && f.kind === 'timeline' && f.events.some((e) => !lesson.includes(String(e.year)))) return 'a imagem traz um ano que a lição não citou';
  const textAnswer = key.number == null && (q.type === 'multiple_choice' || !valuesOf(key.text).length);
  const numeric = key.number != null || valuesOf(key.text).length > 0;
  // Alternativa em texto e alternativa em número perguntam coisas diferentes no mesmo gráfico.
  const d = due(f, plain(said.replace(/\$/g, '')), f.kind === 'graph' ? textAnswer : !numeric, key.text);
  if (!d) return 'o app não consegue conferir a resposta pela imagem';
  if (!fits(d, key.text, key.number, key.tolerance)) return 'a resposta não bate com a imagem';
  if (key.others.some((o) => fits(d, o, null, 0))) return 'pela imagem, outra alternativa também está certa';
  return null;
}

const NOUN = '(?:figuras?|gr[áa]ficos?|imagem|ilustra[çc][ãa]o|desenho|diagrama|esquema|linha do tempo|picture|image|graph|chart|diagram|timeline|imagen|dibujo|l[íi]nea de tiempo)';
const LOOK = new RegExp(`(?:observ|vej|analis|olh|look at|see|mir)\\p{L}*\\s+(?:n?[oa]s?|a[os]?|the|el|la|esta?|this)?\\s*${NOUN}|${NOUN}\\s+(?:abaixo|acima|ao lado|a seguir|below|above|shown|de abajo|siguiente)|(?:n|d|pel)a figura|(?:in|from) the figure|(?:en|de) la figura`, 'iu');

/** O enunciado manda olhar uma imagem. Sem ela, não tem como responder. */
export const asksForFigure = (q: Pick<Question, 'prompt' | 'context'>): boolean => LOOK.test(`${q.context ?? ''} ${q.prompt}`);
/** Qualquer menção a gráfico, figura, circuito…: usada quando a IA mandou uma imagem que foi recusada. */
export const mentionsFigure = (q: Pick<Question, 'prompt' | 'context'>): boolean => new RegExp(`${NOUN}|circuito|circuit|reta num[ée]rica|number line|recta num[ée]rica`, 'iu').test(`${q.context ?? ''} ${q.prompt}`);
