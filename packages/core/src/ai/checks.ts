import { pureNumber, unifySymbols } from '../engine/answerText';
import { normalizeText } from '../engine/text';

/**
 * Conferências que o app faz sozinho no que a IA escreve, sem gastar outro pedido:
 * contas que não fecham, dinheiro da época errada, citação de fonte que a IA não tem como saber
 * e o que não pode faltar em cada assunto. Erram para o lado seguro: na dúvida, não acusam.
 */

// ── Contas ───────────────────────────────────────────────────────────────────

const NUM = String.raw`-?\d+(?:[.,]\d+)?`;
const EQUATION = new RegExp(String.raw`(?<![\w.,)\]}²³^%])(?<![*/+\-^]\s*)(${NUM}(?:\s*[*/+-]\s*${NUM})+)\s*([=~])\s*(${NUM})(?![\d.,]*\d)(?!\s*(?:[*/^+(]|-\s*\d|%|x\s*10|[²³]))(?![a-zA-Z²³])`, 'g');

/** Tira a roupa do LaTeX de contas simples: \frac{6,41}{2} \approx 1{,}96 → (6,41/2) ~ 1,96. */
function plainMath(s: string): string {
  return unifySymbols(s.replace(/\{,\}/g, ',').replace(/\{\.\}/g, '.'))
    .replace(/\\[dt]?frac\s*\{\s*(-?[\d.,]+)\s*\}\s*\{\s*(-?[\d.,]+)\s*\}/g, '$1/$2')
    .replace(/\\(?:cdot|times)(?![a-zA-Z])/g, '*')
    .replace(/\\div(?![a-zA-Z])|÷/g, '/')
    .replace(/\\(?:approx|simeq|cong)(?![a-zA-Z])|≈|≅|≃/g, '~')
    .replace(/\\[,;:! ]|\\q?quad(?![a-zA-Z])/g, ' ')
    .replace(/\$/g, ' ');
}

const toNumber = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'));

function evaluate(expr: string): number | null {
  const tokens = expr.match(new RegExp(String.raw`(?<=[\d]\s*)[*/+-]|${NUM}`, 'g'));
  if (!tokens || tokens.length % 2 === 0) return null;
  const values = [toNumber(tokens[0]!)];
  const signs: string[] = [];
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i]!;
    const v = toNumber(tokens[i + 1]!);
    if (!Number.isFinite(v)) return null;
    if (op === '*') values[values.length - 1]! *= v;
    else if (op === '/') {
      if (v === 0) return null;
      values[values.length - 1]! /= v;
    } else {
      signs.push(op);
      values.push(v);
    }
  }
  return values.slice(1).reduce((acc, v, i) => (signs[i] === '-' ? acc - v : acc + v), values[0]!);
}

/**
 * Contas só com números que não fecham ("6,41/2 ≈ 1,96"). Devolve cada uma como está escrita.
 * Arredondamento normal passa; conta com unidade no meio, potência ou número com ponto de milhar não é olhada.
 */
export function wrongSums(text: string): string[] {
  const out: string[] = [];
  const s = plainMath(text);
  for (const m of s.matchAll(EQUATION)) {
    const [all, expr, , result] = m as unknown as [string, string, string, string];
    if (/\d{1,3}\.\d{3}(?!\d)/.test(all)) continue; // 1.500 pode ser mil e quinhentos
    const value = evaluate(expr);
    const said = toNumber(result);
    if (value == null || !Number.isFinite(value) || !Number.isFinite(said)) continue;
    // "1889 - 1930 = 41 anos": o sinal não importa em conta de datas.
    if (/^(?:1\d|20)\d\d\s*-\s*(?:1\d|20)\d\d$/.test(expr.trim()) && Math.abs(value) === Math.abs(said)) continue;
    const decimals = /[.,](\d+)$/.exec(result)?.[1]?.length ?? 0;
    const exact = decimals === 0 && !/[/.,]/.test(expr);
    const tolerance = exact ? 1e-9 : Math.max(1.001 * 10 ** -decimals, Math.abs(value) * 0.01);
    if (Math.abs(value - said) > tolerance) out.push(all.trim());
  }
  return out;
}

// ── Dinheiro e inflação ──────────────────────────────────────────────────────

/** Preço em reais num ano anterior ao real (julho de 1994), sem dizer que é valor de hoje. */
export function moneyBeforeReal(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .filter((s) => /R\\?\$\s?\d/.test(s) && /\b1[5-9]\d\d\b/.test(s))
    .filter((s) => {
      const years = [...s.matchAll(/\b(1[5-9]\d\d|20\d\d)\b/g)].map((m) => Number(m[1]));
      return years.every((y) => y < 1994) && !/hoje|atua(?:l|is)|equival|corrigid|convertid/i.test(s);
    })
    .map((s) => s.trim().slice(0, 160));
}

/** "Inflação de 48% = perdeu quase metade do poder de compra": a perda é 1 − 1/(1 + inflação). */
export function wrongInflationLoss(text: string): string[] {
  const out: string[] = [];
  for (const s of text.split(/(?<=[.!?])\s+|\n+/)) {
    const inflation = /infla[çc][ãa]o[^.!?]{0,60}?(\d+(?:,\d+)?)\s*\\?%/i.exec(s);
    if (!inflation || !/poder de compra|perde[ru]|perda/i.test(s)) continue;
    const i = toNumber(inflation[1]!) / 100;
    const real = 1 - 1 / (1 + i);
    const rest = s.slice(inflation.index + inflation[0].length);
    const pct = /(\d+(?:,\d+)?)\s*\\?%/.exec(rest);
    const said = pct ? toNumber(pct[1]!) / 100 : /metade/i.test(rest) ? 0.5 : /um ter[çc]o/i.test(rest) ? 1 / 3 : null;
    if (said != null && Math.abs(said - real) > 0.06) out.push(s.trim().slice(0, 160));
  }
  return out;
}

// ── Fonte inventada ──────────────────────────────────────────────────────────

const AGENCIES = 'IBGE|Inep|Ipea|Datafolha|Ibope|FGV|Fiocruz|INPE|Embrapa|OMS|ONU|Unesco|Unicef|FAO|OCDE|Banco Mundial|Minist[ée]rio d[aeo]s? \\p{Lu}\\p{L}+';

/**
 * Texto que cita dado de instituição ou obra de autor de verdade. A IA escreve de cabeça, sem consultar
 * nada: numa questão nova, essa citação pode ser inventada, então a questão não é usada.
 */
export function unverifiableSource(text: string): string | null {
  const s = text.replace(/\s+/g, ' ');
  const data = new RegExp(`(?:segundo|dados?|pesquisa|levantamento|relat[óo]rio|censo|estat[íi]sticas?|de acordo com|conforme)[^.!?]{0,50}?(?<!\\p{L})(?:${AGENCIES})(?!\\p{L})`, 'u').exec(s);
  if (data) return data[0];
  const work = /(?:poema|versos?|soneto|estrofe|trecho|fragmento|excerto|cr[ôo]nica|conto|romance|can[çc][ãa]o|letra)s?(?:\s+\p{Ll}+){0,3}\s+(?:de|do|da)\s+\p{Lu}\p{L}+(?:\s+(?:de|da|do|dos|das|\p{Lu}\p{L}+))*/u.exec(s);
  if (work) return work[0];
  const credit = /\((?:\p{Lu}[\p{L}.]+[ ,]+){1,5}[^()]{0,60}(?:1[5-9]|20)\d\d[^()]{0,20}\)|Dispon[íi]vel em|Adaptado de|Acesso em/u.exec(s);
  return credit ? credit[0] : null;
}

// ── O que não pode faltar ────────────────────────────────────────────────────

/**
 * Assuntos em que a IA já deixou de fora o principal. `when` olha o nome da trilha e da lição.
 * Cada item vale se aparecer qualquer uma das formas separadas por "|".
 */
const ESSENTIALS: { track: RegExp; lesson: RegExp; must: string[] }[] = [
  {
    track: /ditadura|regime militar|golpe de (?:19)?64|governo militar/,
    lesson: /1964|golpe|antecedente|causa|crise|origem|origens|contexto|caminho|jango|goulart/,
    must: ['João Goulart|Jango|Goulart', 'renúncia de Jânio Quadros|Jânio', 'reformas de base', 'parlamentarismo|parlamentarista', 'Guerra Fria'],
  },
  {
    track: /ditadura|regime militar|governo militar/,
    lesson: /repress|censura|ai-?5|ato institucional|anos de chumbo|autoritar|endurec/,
    must: ['AI-5|Ato Institucional nº 5|Ato Institucional n. 5|Ato Institucional número 5', 'censura', 'tortura', 'Médici'],
  },
  {
    track: /ditadura|regime militar|governo militar/,
    lesson: /abertura|redemocrat|diretas|fim d|transi[cç]|anistia/,
    must: ['Geisel', 'Figueiredo', 'Lei da Anistia|anistia', 'Diretas Já', 'Tancredo Neves|Tancredo'],
  },
  {
    track: /era vargas|getulio|vargas|estado novo/,
    lesson: /1930|revolu|causa|origem|crise|chegada|antecedente/,
    must: ['café com leite|café-com-leite', 'crise de 1929|quebra da bolsa', 'Júlio Prestes', 'João Pessoa', 'Aliança Liberal'],
  },
  {
    track: /era vargas|getulio|vargas|estado novo/,
    lesson: /estado novo|1937|ditadura|golpe/,
    must: ['Plano Cohen', 'Constituição de 1937|Polaca', 'DIP|Departamento de Imprensa e Propaganda', 'CLT|Consolidação das Leis do Trabalho'],
  },
  {
    track: /revolucao francesa/,
    lesson: /causa|origem|antecedente|crise|contexto|antigo regime|inicio/,
    must: ['Terceiro Estado|3º Estado', 'Luís XVI', 'Estados Gerais|Assembleia dos Estados', 'Iluminismo|iluminista', 'crise financeira|crise econômica|dívida'],
  },
  {
    track: /guerra fria/,
    lesson: /origem|causa|inicio|contexto|bipolar|que foi|introdu/,
    must: ['Estados Unidos|EUA', 'União Soviética|URSS', 'capitalismo|capitalista', 'socialismo|socialista|comunismo', 'Doutrina Truman|Plano Marshall'],
  },
  {
    track: /independencia do brasil/,
    lesson: /causa|processo|caminho|antecedente|origem|contexto|1822|1808/,
    must: ['1808|vinda da família real|chegada da corte', 'Revolução do Porto|Revolução Liberal do Porto', 'Dom Pedro|D. Pedro', 'José Bonifácio'],
  },
];

/** Itens obrigatórios para esta lição, pelo nome da trilha, da lição e o objetivo. */
export function essentialsFor(track: string, lesson: string): string[] {
  const t = normalizeText(track);
  const l = normalizeText(lesson);
  return ESSENTIALS.find((e) => e.track.test(t) && e.lesson.test(l))?.must ?? [];
}

const SMALL = new Set(['para', 'com', 'dos', 'das', 'uma', 'que', 'como', 'entre', 'sobre', 'pela', 'pelo']);

/** O texto fala deste item? Aceita alternativas com "|" e não exige a frase igual. */
export function mentions(text: string, item: string): boolean {
  const t = ` ${normalizeText(text).replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  return item.split('|').some((alt) => {
    const a = normalizeText(alt).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (!a) return false;
    if (t.includes(` ${a} `)) return true;
    const words = a.split(' ').filter((w) => (w.length > 3 && !SMALL.has(w)) || /\d/.test(w));
    if (words.length < 2) return words.length === 1 && t.includes(` ${words[0]!.slice(0, Math.max(5, words[0]!.length - 2))}`);
    return words.filter((w) => t.includes(` ${w.slice(0, Math.max(4, w.length - 2))}`)).length >= Math.ceil(words.length * 0.7);
  });
}

/** Itens que faltaram. Os da lista do app (com "|") são todos obrigatórios; dos que a IA planejou, até 1/3 pode faltar. */
export function missingTopics(text: string, must: string[], planned: string[] = []): string[] {
  const hard = must.filter((m) => !mentions(text, m)).map((m) => m.split('|')[0]!);
  const soft = planned.filter((m) => !mentions(text, m));
  return soft.length > planned.length / 3 ? [...hard, ...soft] : hard;
}

// ── "Fonte: material, p. N" ──────────────────────────────────────────────────

/**
 * O trecho pode mesmo ter saído desta página do material? Compara as palavras de conteúdo: se quase
 * nenhuma está na página, a IA citou a fonte à toa. Texto curto demais para julgar passa.
 */
export function supportedByPage(body: string, sourceText: string, page: number): boolean {
  const parts = sourceText.split(/\[p\. ?(\d+)\]/);
  let text = '';
  for (let i = 1; i < parts.length; i += 2) if (Number(parts[i]) === page) text += ` ${parts[i + 1]}`;
  if (!text.trim()) return true;
  const stems = (s: string) => new Set((normalizeText(s).match(/\p{L}{5,}/gu) ?? []).map((w) => w.slice(0, 5)));
  const said = stems(body);
  if (said.size < 5) return true;
  const there = stems(text);
  return [...said].filter((w) => there.has(w)).length / said.size >= 0.3;
}

// ── Tema sem sentido ─────────────────────────────────────────────────────────

const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjklç', 'zxcvbnm', '1234567890'];

/** "🦄🦄 asdfgh qwerty zzz": só figurinhas ou teclas batidas. Sigla (DNA, HTML) e palavra curta passam. */
export function looksLikeNonsense(text: string): boolean {
  const words = normalizeText(text).match(/\p{L}+/gu) ?? [];
  if (!words.length) return !/\d/.test(text);
  return words.every((w) => {
    if (/^(\p{L})\1+$/u.test(w)) return true;
    if (w.length >= 4 && KEYBOARD_ROWS.some((r) => r.includes(w) || [...r].reverse().join('').includes(w))) return true;
    return w.length >= 6 && !/[aeiouy]/.test(w) && /^[a-z]+$/.test(w);
  });
}

/** Valor numérico de uma alternativa ("R$ 40,00", "$3,20$ m/s²"), para comparar com a explicação. */
export function optionNumber(option: string): number | null {
  const s = plainMath(option).replace(/R\\?|\\(?:text|mathrm)\{[^{}]*\}/g, ' ').trim();
  const m = /^(-?\d+(?:[.,]\d+)?)(?!\d)/.exec(s);
  const v = m ? pureNumber(m[1]!) : null;
  return v?.length === 1 ? v[0]! : null;
}
