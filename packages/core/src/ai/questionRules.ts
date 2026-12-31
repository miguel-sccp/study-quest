import type { Question } from '../domain/types';
import { hasTwoAnswers } from '../engine/options';
import { normalizeAnswer, unifySymbols } from '../engine/answerText';
import { stripAccents } from '../engine/text';
import { animalSlip, fillSlip, matchSlip, optionSlip, trophics, type Trophic } from './foodChain';

/**
 * Regras das questões que o app confere sozinho, sem gastar outro pedido de IA: gabarito que não bate com
 * a própria resolução, nível trófico trocado, pergunta sobre o que a lição não ensinou e pergunta repetida.
 * Como em checks.ts, na dúvida não acusam.
 */

// ── Níveis tróficos ──────────────────────────────────────────────────────────

/** Os níveis citados no texto, com o número do livro e sem repetir (produtor = 1). */
export const trophicRanks = (s: string): number[] => [...new Set(trophics(unifySymbols(s)).map((t) => t.n))];

/** O que liga o nível a quem está nele: "é", "ocupam o", "(". "Para", "e" e "do" são outra coisa. */
const LINK = /^(?:\s|[(,:=–—-]|(?<!\p{L})(?:é|são|está|estão|fica|ficam|ocupa|ocupam|forma|formam|pertence|pertencem|representa|representam|corresponde|correspondem|ocupado|formado|composto|constituído|representado|ou seja|isto é|que|onde|temos|no|ao|aos|a|o|os|pelo|pelos|por)(?!\p{L}))*$/iu;

/** "Terceiro nível trófico (consumidores terciários)": nos livros o 3º nível é o consumidor secundário. */
export function trophicSlip(text: string): string | null {
  for (const s of unifySymbols(text).split(/(?<=[.!?;])\s+|\n+/)) {
    if (/\bn[ãa]o\b|respectiv|confund|em vez de|errad|incorret|\berro\b/i.test(s)) continue;
    const t = trophics(s);
    const pairs: [Trophic, Trophic][] = [];
    // Um par só, ou uma lista em que cada nível vem com o seu: "produtores (1º nível), herbívoros (2º nível)".
    if (t.length % 2 === 0 && t.every((x, i) => i % 2 === 0 || x.kind !== t[i - 1]!.kind) && t.every((x, i) => i < 2 || x.kind === t[i - 2]!.kind)) for (let i = 0; i < t.length; i += 2) pairs.push([t[i]!, t[i + 1]!]);
    // Colado entre parênteses vale mesmo com outros níveis na frase.
    else t.forEach((x, i) => { const y = t[i + 1]; if (y && x.kind !== y.kind && /^\s*\(\s*(?:os?\s+)?$/i.test(s.slice(x.to, y.from))) pairs.push([x, y]); });
    // "n = número do nível trófico (1 = consumidores primários)".
    const numbered = /n[ií]vel tr[óo]fico/i.test(s) && !/\b0\s*=/.test(s)
      ? [...s.matchAll(/(?<![\d.,])([1-5])\s*=\s*(?:os?\s+)?(?=\p{L})/gu)].flatMap((m) => t.filter((x) => x.kind === 'who' && x.from === m.index + m[0].length && x.n !== Number(m[1])))
      : [];
    if (numbered.length || pairs.some(([a, b]) => a.n !== b.n && LINK.test(s.slice(a.to, b.from)))) return 'nível trófico trocado (produtores são o 1º nível, consumidores primários o 2º, secundários o 3º, terciários o 4º)';
  }
  return null;
}

/** O texto sem as frases que trocam o nível trófico ou põem um animal no nível errado. */
export function withoutTrophicSlip(text: string): string {
  const wrong = (s: string) => trophicSlip(s) ?? animalSlip(s, text);
  return wrong(text) ? text.split(/((?<=[.!?;])\s+|\n+)/).filter((part) => !wrong(part)).join('').replace(/ {2,}/g, ' ').trim() : text;
}

const amount = (s: string) => Number((/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(s) ? s.replace(/\./g, '') : s).replace(',', '.'));

/**
 * Regra dos 10%: quanto deveria chegar ao nível pedido. Só responde quando o enunciado traz uma quantidade
 * de energia, de quem ela é e um nível de destino, e não pergunta o que se perde.
 */
export function tenPercentAnswer(prompt: string): number | null {
  const s = unifySymbols(prompt).replace(/\\%/g, '%').replace(/(\d)\s(?=\d{3}(?!\d))/g, '$1');
  if (!/10\s*%|dez por cento/i.test(s) || /perd|dissip|calor|porcent|percent|\btotal\b|soma/i.test(s.replace(/dez por cento/gi, ''))) return null;
  const values = [...s.matchAll(/(\d[\d.]*(?:,\d+)?)\s*(kcal|cal|kj|joules?|j)(?!\p{L})/giu)];
  if (values.length !== 1) return null;
  const v = values[0]!;
  const t = trophics(s);
  const gap = (x: Trophic) => (x.to <= v.index ? s.slice(x.to, v.index) : s.slice(v.index + v[0].length, x.from));
  const near = t.filter((x) => !/quant|qual|chega|receb/i.test(gap(x))).sort((a, b) => gap(a).length - gap(b).length)[0];
  if (!near || gap(near).length > 60) return null;
  const goals = [...new Set(t.filter((x) => x !== near).map((x) => x.n))];
  return goals.length === 1 && goals[0] !== near.n ? amount(v[1]!) * 0.1 ** (goals[0]! - near.n) : null;
}

const close = (a: number, b: number, slack = 0) => Math.abs(a - b) <= Math.max(slack, Math.abs(b) * 0.011, 1e-9);

// ── Gabarito contra a própria explicação ─────────────────────────────────────

const N = String.raw`-?\d+(?:[.,]\d+)*`;

/** Todos os números de um texto, com fração, π e potência de 10; "1.500" vale como 1500 e como 1,5. */
export function numbersIn(text: string): number[] {
  const s = unifySymbols(text).replace(/\{,\}/g, ',').replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '$1/$2').replace(/\\(?:cdot|times)(?![a-zA-Z])|×|·/g, '*').replace(/\\pi(?![a-zA-Z])/g, 'π').replace(/\\[,;:! ]|\$/g, '').replace(/(\d)\s(?=\d{3}(?!\d))/g, '$1');
  const read = (x: string) => [amount(x), Number(x.replace(/\./g, '').replace(',', '.')), Number(x.replace(',', '.'))].filter(Number.isFinite);
  const out = [...s.matchAll(new RegExp(N, 'g'))].flatMap((m) => read(m[0]));
  for (const m of s.matchAll(new RegExp(`(${N})\\s*/\\s*(${N})`, 'g'))) for (const a of read(m[1]!)) for (const b of read(m[2]!)) if (b) out.push(a / b);
  for (const m of s.matchAll(new RegExp(`(${N})\\s*\\*?\\s*π`, 'g'))) out.push(...read(m[1]!).map((x) => x * Math.PI));
  for (const m of s.matchAll(new RegExp(`(?:(${N})\\s*[*x]\\s*)?10\\s*\\^\\s*\\{?\\s*(-?\\d+)`, 'g'))) for (const a of m[1] ? read(m[1]) : [1]) out.push(a * 10 ** Number(m[2]));
  return out;
}

/** A resolução chega a um número e o gabarito traz outro, que não aparece nela em lugar nenhum. */
export function answerNotInSolution(answer: number, solution: string, tolerance = 0): boolean {
  if (!new RegExp(`[=≈]\\s*\\$?\\s*${N}(?!\\s*(?:[*/^+(-]|\\\\(?:cdot|times)|[²³]|[.,]?\\d))`).test(unifySymbols(solution))) return false;
  // Trocar de unidade ou de porcentagem no fim é normal.
  return !numbersIn(solution).some((v) => [1, 100, 0.01, 1000, 0.001].some((k) => close(Math.abs(v * k), Math.abs(answer), tolerance)));
}

/** O que a explicação diz logo no começo: "Falso, porque…" → false. Sem veredito claro, null. */
export function statedVerdict(explanation: string): boolean | null {
  const m = /^\s*(?:(?:a|essa|esta)\s+(?:afirma[çc][ãa]o|frase|senten[çc]a)\s+(?:é|está)\s+(verdadeira|correta|certa|falsa|errada|incorreta)(?!\p{L})|(verdadeir[oa]|corret[oa]|cert[oa]|fals[oa]|errad[oa]|incorret[oa])\s*(?:[.,:;!–—-]|porque|pois|$))/iu.exec(explanation);
  return m ? /^(?:v|cor|cer)/i.test(m[1] ?? m[2]!) : null;
}

/** "Todas as anteriores" como certa deixa as outras certas também; "A e B" se perde porque a tela embaralha. */
export function pointsAtOthers(options: string[], correct: number[]): boolean {
  return options.some((o, i) => /^(?:apenas |somente |s[óo] )?(?:as )?(?:alternativas |op[çc][õo]es |letras )?[a-e] e [a-e]\.?$/i.test(o.trim()) || (correct.includes(i) && /^todas (?:as|elas)(?!\p{L}).{0,40}$/iu.test(o.trim()) && /anterior|acima|alternativa|op[çc]|correta|elas/i.test(o)));
}

/** "do maior para o menor": a explicação pode listar os mesmos itens ao contrário. */
const BACKWARDS = /decrescente|do maior|mais (?:alt|nov|recent)\p{L}* (?:para|ao|até)|de tr[áa]s/iu;

/**
 * Ordem do gabarito diferente da que a própria explicação mostra ("Produtor → Consumidor primário → …"), ou
 * níveis tróficos fora de sequência. Citar os itens soltos numa frase não conta: só uma sequência montada.
 */
export function orderSlip(items: string[], explanation: string): string | null {
  const ranks = items.map((i) => { const t = trophics(unifySymbols(i)); return t.length === 1 ? t[0]!.n : null; });
  if (ranks.every((r): r is number => r != null) && new Set(ranks).size === ranks.length) {
    const up = ranks.every((r, i) => i === 0 || r > ranks[i - 1]!);
    const down = ranks.every((r, i) => i === 0 || r < ranks[i - 1]!);
    if (!up && !down) return 'os níveis tróficos estão fora de ordem';
  }
  const text = plain(unifySymbols(explanation)).replace(/\*\*|__/g, '');
  const at = items.map((i) => { const w = plain(unifySymbols(i)).trim().replace(/[.;]$/, ''); return { from: text.indexOf(w), to: text.indexOf(w) + w.length }; });
  if (at.some((a) => a.from < 0)) return null;
  const shown = at.map((a, i) => ({ ...a, i })).sort((a, b) => a.from - b.from);
  const chained = shown.every((a, k) => k === 0 || /^s?\s*(?:\([^)]*\)\s*)?(?:→|->|➔|⟶|>)\s*(?:os?|as?)?\s*$/.test(text.slice(shown[k - 1]!.to, a.from)));
  if (!chained || BACKWARDS.test(explanation)) return null;
  return shown.every((a, k) => a.i === k) ? null : 'a ordem do gabarito não é a da explicação';
}

/** "Qual animal abaixo…?" numa resposta escrita: o aluno não vê opção nenhuma. */
const LISTED = /(?<!\p{L})(?:qua(?:l|is)|quem|que)(?!\p{L})[^?]{0,60}(?<!\p{L})(?:abaixo(?!\s+d[eoa])|a seguir|seguintes|alternativas|op[çc][õo]es)(?!\p{L})/iu;
const asksHiddenList = (q: Question): boolean =>
  q.type === 'short_answer' && !q.context && !q.figure && LISTED.test(q.prompt) && !/[:\n$]|figura|gr[áa]fico|imagem|esquema|tabela|linha do tempo|tri[âa]ngulo|circuito/i.test(q.prompt);

/** Questão pronta com erro que dá para provar. Serve para as novas e para as que já estavam guardadas. */
export function provenWrong(q: Question): string | null {
  const said = `${q.context ?? ''} ${q.prompt}`;
  // Em "ache o erro" e em afirmação falsa, o erro pode ser justamente o assunto.
  if (q.type === 'find_error') return null;
  if (q.type === 'true_false') {
    const v = statedVerdict(q.explanation);
    if (v != null && v !== q.answer) return 'o gabarito diz uma coisa e a explicação diz outra';
    return q.answer ? (trophicSlip(said) ?? animalSlip(said, q.explanation)) : null;
  }
  const slip = trophicSlip(said) ?? trophicSlip(q.explanation) ?? animalSlip(said) ?? animalSlip(q.explanation, said);
  if (slip) return slip;
  if (q.type === 'ordering') return orderSlip(q.items.map((i) => i.text), q.explanation);
  if (asksHiddenList(q)) return 'manda escolher de uma lista que não aparece';
  if (q.type === 'short_answer') return optionSlip(said, [q.accepted[0] ?? ''], [0], q.explanation);
  if (q.type === 'fill_blank') return fillSlip(q.template, q.blanks.map((b) => b.accepted[0] ?? ''), said);
  if (q.type === 'matching') return matchSlip(q.pairs, said);
  if (q.type === 'multiple_choice') {
    const options = q.options.map((o) => o.text);
    const right = q.options.flatMap((o, i) => (q.correctOptionIds.includes(o.id) ? [i] : []));
    if (hasTwoAnswers(said, options, right)) return 'mais de uma opção está certa';
    if (pointsAtOthers(options, right)) return 'uma alternativa depende das outras';
    const animal = optionSlip(said, options, right, q.explanation);
    if (animal) return animal;
    const due = tenPercentAnswer(said);
    const one = right.length === 1 ? new RegExp(`^\\s*\\$?(${N})`).exec(unifySymbols(options[right[0]!]!)) : null;
    if (due != null && one && !numbersIn(one[1]!).some((v) => close(v, due))) return `pela regra dos 10% chegam ${String(+due.toPrecision(6)).replace('.', ',')}`;
  }
  if (q.type === 'numeric') {
    const due = tenPercentAnswer(said);
    if (due != null && !close(q.answer, due, q.tolerance)) return `pela regra dos 10% chegam ${String(+due.toPrecision(6)).replace('.', ',')}, e não ${String(q.answer).replace('.', ',')}`;
    if (q.solution && answerNotInSolution(q.answer, `${q.solution}\n${q.explanation}`, q.tolerance)) return 'o gabarito não é o resultado da resolução';
  }
  return null;
}

// ── Só o que a lição ensinou ─────────────────────────────────────────────────

/** Palavras de quem escreve critério ou enunciado: não são matéria. */
const FRAME = new Set('cita citar mencio explic descre aprese relaci identi compar reconh defini demons indica aponta exempl respos clara claro clareza claram organi lingua texto corret coeren argume import conceit utiliz usando aluno estuda pelo menos dois duas tres entre sobre como para quando porque diferen formas forma cada outro outros mesmo maneira processo funcao papel ideia ideias termos termo palavras'.split(' ').map((w) => w.slice(0, 6)));

const plain = (s: string) => stripAccents(s).toLowerCase();
/** Radical curto: "biogeoquímicos" → "biogeoq", "energética" → "energet". */
const stem = (w: string) => w.slice(0, Math.max(4, Math.min(w.length - 2, 7)));
const content = (s: string) => (plain(s).match(/[a-z]{4,}/g) ?? []).filter((w) => !FRAME.has(w.slice(0, 6)));

/** Quanto do que foi pedido (0 a 1) aparece no texto da lição. Sem palavra de matéria, 1. */
export function taughtShare(asked: string, lesson: string): number {
  const words = [...new Set(content(asked).map(stem))];
  const there = plain(lesson);
  return words.length ? words.filter((w) => there.includes(w)).length / words.length : 1;
}

/** Critérios da dissertativa que a lição ensinou: cobrar "ciclos biogeoquímicos" sem ter explicado não é justo. */
export const taughtRubric = (rubric: string[], lesson: string): string[] => rubric.filter((r) => taughtShare(r, lesson) >= 0.5);

const asSet = (s: string) => new Set((plain(s).match(/[a-z]{4,}|\d+(?:[.,]\d+)?/g) ?? []).map((w) => (/^\d/.test(w) ? w : stem(w))));

/** Duas perguntas com quase as mesmas palavras e os mesmos números. */
export function sameQuestion(a: string, b: string): boolean {
  const x = asSet(a);
  const y = asSet(b);
  if (x.size < 4 || y.size < 4) return false;
  const digits = (s: Set<string>) => [...s].filter((w) => /^\d/.test(w)).sort().join('|');
  if (digits(x) !== digits(y)) return false;
  const both = [...x].filter((w) => y.has(w)).length;
  return both / (x.size + y.size - both) >= 0.75;
}

const rightOption = (q: Extract<Question, { type: 'multiple_choice' }>) => q.options.filter((o) => q.correctOptionIds.includes(o.id)).map((o) => o.text).join(' ');

/**
 * Questão que não está provada errada, mas é fraca: cobra palavra que a lição não disse, repete a pergunta
 * rápida ou é um "a única" discutível. Só sai se a lição continuar com questões suficientes (ver generate.ts).
 */
export function weakReason(q: Question, lesson: string, checks: { prompt: string; answer: string }[], before: Question[]): string | null {
  const given = `${lesson} ${q.context ?? ''} ${q.prompt}`;
  const missing = (accepted: string[]) => accepted.every((a) => taughtShare(a, given) === 0);
  // "Qual é a hipotenusa da figura?" em dois triângulos diferentes são duas questões.
  const sameFigure = (b: Question) => JSON.stringify(b.figure) === JSON.stringify(q.figure);
  // A mesma conta da pergunta rápida, com os mesmos números, já foi respondida na lição.
  if (q.type === 'numeric' && checks.some((c) => sameQuestion(q.prompt, c.prompt))) return 'repete a pergunta rápida da lição';
  // "Na regra dos 10%, apenas ___ da energia passa": o número já está escrito na frase.
  if (q.type === 'fill_blank' && q.blanks.some((b) => b.accepted.some((a) => /\d/.test(a) && a.trim().length > 1 && ` ${normalizeAnswer(`${q.prompt} ${q.template}`)} `.includes(` ${normalizeAnswer(a)}`)))) return 'a resposta já está no enunciado';
  if (q.type === 'short_answer' && missing(q.accepted)) return 'a resposta não aparece na lição';
  if (q.type === 'fill_blank' && q.blanks.some((b) => missing(b.accepted))) return 'a resposta não aparece na lição';
  if (q.type === 'true_false' && !q.answer && /(?<!\p{L})(?:o|a) únic[oa] (?:fonte|causa|forma|raz[ãa]o|motivo|fun[çc][ãa]o|fator|respons[áa]vel|maneira|jeito)/iu.test(q.prompt)) return '"a única" em verdadeiro ou falso é discutível';
  if (q.type === 'multiple_choice') {
    const all = `${q.prompt} ${rightOption(q)}`;
    if (checks.some((c) => sameQuestion(all, `${c.prompt} ${c.answer}`))) return 'repete a pergunta rápida da lição';
    if (before.some((b) => b.type === 'multiple_choice' && sameFigure(b) && sameQuestion(all, `${b.prompt} ${rightOption(b)}`))) return 'pergunta repetida';
  } else if (q.type !== 'fill_blank' && before.some((b) => b.type === q.type && sameFigure(b) && sameQuestion(q.prompt, b.prompt))) return 'pergunta repetida';
  return null;
}
