import { levenshtein, normalizeText, stripAccents, typoBudget, type TextMatch } from './text';

/**
 * Compara o que o aluno escreveu com a resposta certa aceitando outros jeitos de escrever a MESMA
 * resposta: "−4" (o sinal de menos que o app mostra), "c = -8" quando a resposta é -8, "4,0" e "4",
 * "os reagentes da fotossíntese" quando a pergunta fala da fotossíntese e a resposta é "reagentes".
 * Na dúvida, recusa: nada aqui pode transformar resposta errada em certa.
 */

const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const SUB = '₀₁₂₃₄₅₆₇₈₉';

/** Expoente em LaTeX sem os cifrões: "a^{2}" vira "a²", que é como se lê. Entre $...$ fica: ali o app desenha a fórmula. */
export function readablePowers(s: string): string {
  if (s.includes('$')) return s;
  return s.replace(/(?<=[\p{L}\d)\]])\^\{\s*([-−]?)(\d+)\s*\}/gu, (_, sign: string, n: string) => (sign ? '⁻' : '') + [...n].map((d) => SUPER[Number(d)]).join(''));
}

/** Sinais iguais escritos com caracteres diferentes (−, –, ×, ·, x², espaço duro) viram um só. */
export function unifySymbols(s: string): string {
  return s
    .replace(/[\u00a0\u2000-\u200a\u202f]/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    // Menos de verdade e os hífens que não quebram linha ("‑5"), que a IA escreve e ninguém tem no teclado.
    .replace(/[\u2010\u2011\u2212]/g, '-')
    // Travessão só vale como menos quando está colado num número ou numa letra sozinha ("–4", "–x").
    .replace(/(^|[\s(=+*/^,;:])[–—]\s?(?=\d|[a-z]\b)/gi, '$1-')
    .replace(/[×∙·⋅]/g, '*')
    .replace(/[₀₁₂₃₄₅₆₇₈₉]/g, (c) => String(SUB.indexOf(c)))
    .replace(/[⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => '^' + [...m].map((c) => (c === '⁻' ? '-' : c === '⁺' ? '' : SUPER.indexOf(c))).join(''));
}

/** Normaliza para comparar: símbolos, maiúsculas, acentos e os espaços em volta dos sinais da conta. */
export function normalizeAnswer(s: string, caseSensitive = false): string {
  // Carga escrita em cima da linha (H⁺, e⁻) é a mesma que se digita no teclado (H+, e-).
  let t = unifySymbols(readablePowers(s)).replace(/⁺/g, '+').replace(/⁻/g, '-').replace(/^\s*\$+|\$+\s*$/g, '');
  // "10 %", "10%" e "10 por cento" são a mesma resposta.
  t = t.replace(/(\d)\s*(?:\\?%|por cento(?!\p{L}))/giu, '$1%');
  // Só mexe nos espaços se o texto parece conta (tem número ou "=" junto de um sinal).
  if (/[\d=]/.test(t)) t = t.replace(/\s*([=+*/^<>≤≥≠-])\s*/g, '$1');
  return normalizeText(t, { caseSensitive });
}

const FORMULA = /^\d*(?:e(?=\d*[+-])|(?:(?:[A-Z][a-z]?|\((?:[A-Z][a-z]?\d*)+\))\d*)+)(?:\d*[+-]|[+-]\d+)?$/;

/** "Ca²⁺", "$Ca^{2+}$", "Ca 2+" e "Ca+2" → "Ca2+": índices e cargas na linha, sem espaço. */
function flatFormula(s: string): string {
  return s
    .replace(/[₀₁₂₃₄₅₆₇₈₉]/g, (c) => String(SUB.indexOf(c)))
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => String(SUPER.indexOf(c)))
    .replace(/⁺/g, '+')
    .replace(/[⁻\u2212–]/g, '-')
    .replace(/\\(?:ce|text|mathrm|rm)(?![a-zA-Z])/g, '')
    .replace(/[\s{}$^_\u200b-\u200d]/g, '')
    .replace(/([+-])(\d+)$/, (_, sign: string, n: string) => (n === '1' ? '' : n) + sign);
}

/** Fórmula química ou sigla (CO₂, SO₄²⁻, NADPH), em que uma letra ou um sinal a mais já é outra substância. */
function isFormula(s: string): boolean {
  const flat = flatFormula(s);
  return FORMULA.test(flat) && (/[\d+-]/.test(flat) || flat.length <= 5);
}

/** O valor, se o texto for só um número: "-8", "4,0", "1/2". Com unidade, % ou qualquer outra coisa, null. */
export function pureNumber(s: string): number[] | null {
  const t = unifySymbols(s).replace(/\s+/g, '').replace(/[.;,]$/, '');
  const frac = /^([-+]?\d+)\/([-+]?\d+)$/.exec(t);
  if (frac) return Number(frac[2]) === 0 ? null : [Number(frac[1]) / Number(frac[2])];
  if (!/^[-+]?(?:\d+(?:[.,]\d+)?|\d{1,3}(?:\.\d{3})+(?:,\d+)?)$/.test(t)) return null;
  const out: number[] = [];
  if (/^[-+]?\d+(?:[.,]\d+)?$/.test(t)) out.push(Number(t.replace(',', '.')));
  if (/^[-+]?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(t)) out.push(Number(t.replace(/\./g, '').replace(',', '.')));
  return out;
}

const sameNumber = (a: string, b: string): boolean => {
  const x = pureNumber(a);
  const y = pureNumber(b);
  return !!x && !!y && x.some((v) => y.some((w) => Math.abs(v - w) <= 1e-9 * Math.max(1, Math.abs(v), Math.abs(w))));
};

/** "c = -8" → { name: 'c', value: '-8' }. Só com um "=" e um nome curto de incógnita à esquerda. */
export function splitAssignment(s: string): { name: string; value: string } | null {
  const m = /^\s*\$*\s*([a-zA-ZΔα-ωΑ-Ω](?:[_']?\{?[a-zA-Z0-9]{0,2}\}?)?|[a-zA-Z]\([a-zA-Z]\))\s*=\s*([^=]+?)\s*\$*\s*$/.exec(unifySymbols(s));
  return m ? { name: m[1]!.replace(/[_{}']/g, ''), value: m[2]! } : null;
}

/** Letra que a pergunta pede ("qual é o valor de c?"): vale a última citada. Vazio quando não dá para saber. */
function askedVariables(context: string): string[] {
  const s = unifySymbols(context).replace(/[${}\\_]/g, '');
  const re = /(?:(valor(?:es)?|coeficientes?|quanto vale[m]?)|raiz|ra[ií]zes|inc[oó]gnitas?|termo(?: independente)?|constante|determine|calcule|encontre|ache|qual [ée])\s+(?:o valor )?(?:d[eao]s?\s+|a\s+|o\s+)?([a-zA-ZΔα-ω]\d?)(?![\p{L}\d]|\s*[²^+*/=(-])((?:\s*(?:,|e)\s*[a-zA-Z](?![\p{L}\d]))*)/giu;
  let last: string[] = [];
  for (const m of s.matchAll(re)) {
    // "calcule a soma": aqui "a" é artigo, não incógnita.
    if (/^[aeo]$/i.test(m[2]!) && !m[1]) continue;
    last = [m[2]!, ...[...(m[3] ?? '').matchAll(/(?:,|\be)\s*([a-zA-Z])/g)].map((x) => x[1]!)];
  }
  return last;
}

const ORDINALS = ['', 'primeir[oa]', 'segund[oa]', 'terceir[oa]', 'quart[oa]', 'quint[oa]', 'sext[oa]', 's[ée]tim[oa]', 'oitav[oa]', 'non[oa]', 'd[ée]cim[oa]'];

/**
 * Nomes que todo livro usa em sequências, mesmo quando a pergunta não escreve a letra: a1 é o primeiro
 * termo, r é a razão da PA, q a da PG, S a soma. O que a pergunta já dá com número ("de razão 3") não é o pedido.
 */
function conventionalName(name: string, context: string): boolean {
  const open = (what: string) => new RegExp(`(?:${what})(?!\\s*(?:é|=|:|igual a|de|vale)?\\s*\\$?\\s*-?\\d)`, 'iu').test(context);
  const term = /^a(\d{1,2})$/i.exec(name);
  if (term) {
    const n = Number(term[1]);
    const word = ORDINALS[n] ? `|(?<!\\p{L})${ORDINALS[n]} termo` : '';
    return open(`(?<!\\d)${n}\\s?[ºo°ª]? termo${word}${n === 1 ? '|termo inicial' : ''}`);
  }
  if (/^[rq]$/i.test(name)) return open('raz[ãa]o');
  return /^s\d{0,2}$/i.test(name) && open('soma');
}

/** O nome à esquerda do "=" combina com o que a pergunta pede? */
export function nameFits(name: string, context: string): boolean {
  if (!context) return true;
  const asked = askedVariables(context);
  if (asked.length) return asked.some((a) => a.toLowerCase() === name.toLowerCase());
  if (conventionalName(name, context)) return true;
  const plain = unifySymbols(context).replace(/[${}_\\]/g, '');
  const esc = name.replace(/[()]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}])${esc}(?![\\p{L}])`, 'iu').test(plain);
}

/** Palavras que os livros usam uma pela outra. Só trocas que não mudam o sentido em nenhuma matéria. */
const SYNONYMS: string[][] = [
  ['consecutivo', 'seguido', 'sucessivo'], ['consecutiva', 'seguida', 'sucessiva'], ['consecutivos', 'seguidos', 'sucessivos'], ['consecutivas', 'seguidas', 'sucessivas'],
  ['soma', 'adicao'], ['aumenta', 'cresce'], ['aumentam', 'crescem'], ['aumentar', 'crescer'],
  ['diminui', 'decresce'], ['diminuem', 'decrescem'], ['diminuir', 'decrescer'], ['inicio', 'comeco'],
];
const SYNONYM_OF = new Map(SYNONYMS.flatMap((g) => g.map((w) => [w, g[0]!] as const)));

/** A mesma resposta com um sinônimo no lugar ("termos seguidos" por "termos consecutivos"). */
function sameWithSynonyms(given: string, expected: string, context: string): boolean {
  // Pergunta de escolher entre duas palavras: só a exata vale.
  if (/\s(?:ou|or)\s/iu.test(context)) return false;
  const words = (s: string) => tokens(s).map(plainTok).filter((w, i, all) => !(i === 0 && all.length > 1 && ARTICLES.has(w)));
  const g = words(given);
  const e = words(expected);
  if (g.length !== e.length || !g.length) return false;
  const ctx = new Set(tokens(context.replace(/[,;:]/g, ' ')).map(plainTok));
  return g.every((w, i) => w === e[i] || (!ctx.has(w) && SYNONYM_OF.has(w) && SYNONYM_OF.get(w) === SYNONYM_OF.get(e[i]!)));
}

const ARTICLES = new Set(['o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas', 'the', 'an', 'el', 'la', 'los', 'las', 'un', 'una']);
const LEAD = new Set([...ARTICLES, 'é', 'são', 'foi', 'foram', 'era', 'eram', 'seria', 'resposta', 'is', 'are', 'es', 'son']);
const PREPOSITIONS = new Set(['de', 'da', 'do', 'das', 'dos', 'na', 'no', 'nas', 'nos', 'em', 'para', 'pela', 'pelo', 'pelas', 'pelos', 'of', 'in', 'del', 'en']);
/** Palavras que mudam o sentido: com elas, "quase igual" não serve. */
const DANGER = /(?:^|\s)(?:n[ãa]o|nem|sem|nunca|jamais|exceto|menos|falta|aus[êe]ncia|contr[áa]rio|anti|not|without|sin|ou|or|e|y|and|mas)(?=\s|$)|[,;/]/iu;

const tokens = (s: string) => unifySymbols(s).normalize('NFC').toLocaleLowerCase('pt-BR').replace(/["“”'‘’!?.()]/g, ' ').trim().split(/\s+/).filter(Boolean);
const plainTok = (s: string) => stripAccents(s);

/** O que sobra depois da resposta só repete a pergunta ("da fotossíntese")? */
function tailFromQuestion(tail: string[], ctx: Set<string>): boolean {
  if (!tail.length) return true;
  if (!PREPOSITIONS.has(tail[0]!)) return false;
  return tail.every((w) => PREPOSITIONS.has(w) || ARTICLES.has(w) || ctx.has(plainTok(w))) && tail.some((w) => ctx.has(plainTok(w)) && !PREPOSITIONS.has(w) && !ARTICLES.has(w));
}

/** A resposta certa inteira, com palavras em volta que só repetem a pergunta (ou o contrário). */
function sameWithQuestionWords(given: string, expected: string, context: string): boolean {
  const g = tokens(given);
  const e = tokens(expected).filter((w, i, all) => !(i === 0 && all.length > 1 && ARTICLES.has(w)));
  if (!e.length || !g.length || /\d/.test(expected)) return false;
  // Pergunta de escolher entre duas coisas ("reagentes ou produtos?"): só a palavra exata vale.
  if (/\s(?:ou|or)\s/iu.test(context)) return false;
  const ctx = new Set(tokens(context.replace(/\{\{\d+\}\}|_+|[,;:]/g, ' ')).map(plainTok));
  const fits = (long: string[], short: string[]): boolean => {
    for (let i = 0; i + short.length <= long.length; i++) {
      if (!short.every((w, k) => plainTok(long[i + k]!) === plainTok(w))) continue;
      const lead = long.slice(0, i);
      const tail = long.slice(i + short.length);
      if (!lead.length && !tail.length) return true;
      if (DANGER.test([...lead, '|', ...tail].join(' '))) return false;
      if (!lead.every((w) => LEAD.has(w))) return false;
      return tailFromQuestion(tail, ctx);
    }
    return false;
  };
  const strip = (xs: string[]) => (xs.length > 1 && ARTICLES.has(xs[0]!) ? xs.slice(1) : xs);
  if (fits(g, e)) return true;
  // Resposta mais curta que a cadastrada: precisa trazer alguma palavra que a pergunta não deu.
  const short = strip(g);
  return short.some((w) => !ctx.has(plainTok(w)) && !ARTICLES.has(w) && !PREPOSITIONS.has(w)) && fits(e, short);
}

/**
 * Compara a resposta digitada com as aceitas. `context` é o texto da pergunta: sem ele, só valem
 * as formas que não dependem da pergunta (sinais, espaços, número igual).
 */
export function matchAnswer(given: string, accepted: string[], opts: { caseSensitive?: boolean; context?: string } = {}): { match: TextMatch; expected?: string } {
  const cs = !!opts.caseSensitive;
  const context = opts.context ?? '';
  const g = normalizeAnswer(given, cs);
  if (!g) return { match: 'none' };
  let typo: string | undefined;
  for (const a of accepted) {
    const e = normalizeAnswer(a, cs);
    if (g === e || sameNumber(given, a)) return { match: 'exact', expected: a };
    const ga = splitAssignment(given);
    const ea = splitAssignment(a);
    if (ga && !ea && nameFits(ga.name, context) && (normalizeAnswer(ga.value, cs) === e || sameNumber(ga.value, a))) return { match: 'exact', expected: a };
    if (ea && !ga && (g === normalizeAnswer(ea.value, cs) || sameNumber(given, ea.value))) return { match: 'exact', expected: a };
    if (ea && ga && ea.name.toLowerCase() === ga.name.toLowerCase() && sameNumber(ga.value, ea.value)) return { match: 'exact', expected: a };
    if (!cs && context && sameWithQuestionWords(given, a, context)) return { match: 'exact', expected: a };
    if (!cs && sameWithSynonyms(given, a, context)) return { match: 'exact', expected: a };
    // Números nunca passam como "erro de digitação" (12 e 13), nem conta com sinal trocado.
    if (isFormula(a)) {
      const [x, y] = [flatFormula(given).toLowerCase(), flatFormula(a).toLowerCase()];
      if (x === y) return { match: 'exact', expected: a };
      // Quase todo livro escreve também NAD e NADP sem a carga.
      if (!typo && /^nadp?\+$/.test(y) && `${x}+` === y) typo = a;
      continue;
    }
    if (!typo && !/[\d=+*/^<>]/.test(e) && !/[\d=]/.test(g) && levenshtein(g, e) <= typoBudget(e)) typo = a;
  }
  return typo ? { match: 'typo', expected: typo } : { match: 'none' };
}

/** Palavra-chave obrigatória presente como palavra inteira ("-9" não está em "-90" nem em "19"). */
export function hasKeyword(text: string, keyword: string): boolean {
  const g = normalizeAnswer(text);
  const k = normalizeAnswer(keyword);
  if (!k) return true;
  if (/^[-+]?[\d.,/]+$/.test(k)) return new RegExp(`(?<![\\d.,/a-z-])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\d/]|[.,]\\d)`).test(g);
  return g.includes(k);
}
