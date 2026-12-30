import { unifySymbols } from '../engine/answerText';
import { stripAccents } from '../engine/text';

/**
 * Quem fica em cada nível da cadeia alimentar: "rato" como consumidor secundário é gabarito errado.
 * Só entram na tabela os seres vivos que os livros sempre põem no mesmo lugar. Na dúvida, não acusa.
 */

const ORDINALS = ['primeir', 'segund', 'terceir', 'quart', 'quint'];
const RANKS = ['primari', 'secundari', 'terciari', 'quaternari'];

/** Um nível ("3º nível trófico") ou quem fica nele ("consumidores secundários"), com o número do livro: produtor é o 1º. */
export interface Trophic { kind: 'level' | 'who'; n: number; from: number; to: number }

const TROPHIC = /(?:(primeir|segund|terceir|quart|quint)o|([1-5])\s*[ºo°])\s+n[ií]vel(?!\s+de\s+consum)(?:\s+tr[óo]fico)?|n[ií]vel(?:\s+tr[óo]fico)?\s+([1-5])(?![\d.,]*\d|\s*[º°])|(produtor(?:es)?(?!\p{L}))|consumidor(?:es)?\s+(prim[áa]ri|secund[áa]ri|terci[áa]ri|quatern[áa]ri)os?|(herb[íi]voros?)/giu;

export function trophics(s: string): Trophic[] {
  return [...s.matchAll(TROPHIC)].map((m) => {
    const word = m[1] ? ORDINALS.indexOf(m[1].toLowerCase()) + 1 : Number(m[2] ?? m[3] ?? 0);
    const n = word || (m[4] ? 1 : m[6] ? 2 : RANKS.indexOf(stripAccents(m[5]!).toLowerCase()) + 2);
    return { kind: word ? 'level' : 'who', n, from: m.index, to: m.index + m[0].length };
  });
}

/** Níveis em que o ser vivo pode estar (produtor = 1). */
const LIVING: [RegExp, number[]][] = [
  [/capi(?:m|ns)|(?<!\d\s?)grama|gram[íi]neas?|milho|alface|cenouras?|algas?|fitopl[âa]ncton|[áa]rvores?|plantas?(?!\s+carn[íi]vora)/, [1]],
  [/coelhos?|lebres?|gafanhotos?|bois?|vacas?|cavalos?(?!-)|zebras?|girafas?|veados?|cervos?|gnus?|ant[íi]lopes?|capivaras?|lagartas?|ovelhas?|cabras?|pulg(?:ão|ões)/, [2]],
  [/ratos?|camundongos?/, [2]],
  [/zoopl[âa]ncton|krill/, [2, 3]],
  [/[áa]guias?|gavi(?:ão|ões)|falc(?:ão|ões)|corujas?|cobras?|serpentes?|le(?:ão|ões|oas?)|on[çc]as?|tigres?|lobos?(?!-guar)|tubar(?:ão|ões)|jacar[ée]s?|crocodilos?|sapos?|r[ãa]s?|aranhas?|louva-a-deus/, [3, 4, 5]],
  [/fungos?|cogumelos?/, [2, 3, 4, 5]],
];
const ANIMAL = new RegExp(`(?<![\\p{L}-])(?:${LIVING.map(([r]) => `(${r.source})`).join('|')})(?![\\p{L}])`, 'giu');
/** O rato também come inseto: numa cadeia com o gafanhoto antes dele, ele é mesmo o secundário. */
const RAT = 2;

interface Living { kind: 'animal'; name: string; ranks: number[]; rat: boolean; from: number; to: number }

function animals(s: string): Living[] {
  return [...s.matchAll(ANIMAL)].map((m) => {
    const i = LIVING.findIndex((_, k) => m[k + 1] != null);
    return { kind: 'animal', name: m[0].toLowerCase(), ranks: LIVING[i]![1], rat: i === RAT, from: m.index, to: m.index + m[0].length };
  });
}

/** O texto mostra de quem o rato se alimenta, ou uma cadeia montada? Então o lugar dele depende dela. */
const ratMayVary = (all: string): boolean => /→|->|➔|esquema|figura|imagem|diagrama|insetos?|larvas?|gafanhoto|minhocas? (?:e|é|s[ãa]o)|quando/i.test(all) || /cadeia[^.?]{0,25}:/i.test(all);

const WHO = ['', 'produtor', 'consumidor primário', 'consumidor secundário', 'consumidor terciário', 'consumidor quaternário'];
const misplaced = (a: Living, n: number, all: string): string | null =>
  a.ranks.includes(n) || (a.rat && n > 1 && ratMayVary(all)) ? null : `"${a.name}" não é ${WHO[n]}`;

const DOUBT = /(?<!\p{L})(?:n[ãa]o|nunca|nem|jamais|exceto|fosse|seria|confund\p{L}*|em vez de|errad\p{L}*|incorret\p{L}*|erro|falso)(?!\p{L})|\?\s*$/iu;
const ART = String.raw`(?:(?:um|uma|o|a|os|as)\s+)?`;
const IS = String.raw`(?:é|são|está|estão|fica|ficam|ocupa|ocupam|representa|representam|atua|atuam)`;
const EXAMPLE = String.raw`(?:(?:bons?|típicos?|claros?)\s+)?(?:exemplos?\s+(?:típicos?\s+|clássicos?\s+|comuns?\s+)?de\s+)?`;
/** "coelho é um consumidor primário", "coelho (consumidor primário)", "coelho: herbívoro". */
const THEN_LEVEL = new RegExp(`^\\s*(?:(?:,\\s*)?(?:que\\s+)?(?:também\\s+)?${IS}\\s+(?:como\\s+|no\\s+|classificad[oa]s? como\\s+|considerad[oa]s?\\s+)?|[(:=–—]\\s*)${ART}${EXAMPLE}$|^,\\s+$`, 'iu');
const EAT = String.raw`(?:com[ea]m?|ca[çc]am?|devoram?|se alimentam? d[eoa]s?)`;
/** "Ratos comem herbívoros e são consumidores secundários", "a cobra, que come o coelho, é consumidor secundário". */
const EATS_THEN_LEVEL = new RegExp(`^\\s*(?:${EAT}\\s[^.;:]{2,60}?(?:\\s+e|,(?:\\s*(?:e|logo|então|portanto|por isso))?)\\s*(?:${IS}|sendo)|,?\\s*que\\s+${EAT}\\s[^.;:]{2,60}?(?<!\\sque),?\\s+${IS})\\s+${ART}$`, 'iu');
/** "Quem come o coelho é…", "o predador do coelho é…", "comem os produtores, como…": o assunto da frase é outro. */
const NOT_SUBJECT = new RegExp(`(?<!\\p{L})(?:${EAT}|d[eoa]s?|pel[oa]s?|aos?|às?|para|por|entre|sem|com)\\s+${ART}$`, 'iu');
/** "consumidores secundários, como as cobras", "consumidor secundário: sapo", "no terceiro nível está a cobra". */
const THEN_ANIMAL = new RegExp(`^\\s*(?:\\(\\s*(?:ex\\.?:?\\s*|como\\s+|por exemplo,?\\s*)?|[:=]\\s*|,?\\s*(?:tais )?como\\s+|,?\\s*por exemplo,?\\s+|${IS}\\s+)${ART}$`, 'iu');

/** Frase que põe um ser vivo no nível errado. `context` é o resto da questão ou da lição. */
export function animalSlip(text: string, context = ''): string | null {
  const all = unifySymbols(`${context}\n${text}`);
  for (const s of unifySymbols(text).replace(/\*\*|__/g, '').split(/(?<=[.!?;])\s+|\n+/)) {
    if (DOUBT.test(s)) continue;
    const seen = [...animals(s), ...trophics(s)].sort((a, b) => a.from - b.from);
    for (let i = 0; i + 1 < seen.length; i++) {
      const x = seen[i]!;
      const y = seen[i + 1]!;
      const before = s.slice(0, x.from);
      const other = NOT_SUBJECT.test(before) && !/exemplos?(?:\s+\p{L}+)?\s+de\s+$/iu.test(before);
      if (x.kind === 'animal') {
        const far = seen.findIndex((z, k) => k > i && z.kind !== 'animal' && EATS_THEN_LEVEL.test(s.slice(x.to, z.from)));
        const at = far > 0 ? far : y.kind !== 'animal' && THEN_LEVEL.test(s.slice(x.to, y.from)) ? i + 1 : 0;
        if (!at) continue;
        const bad = !other && misplaced(x, (seen[at] as Trophic).n, all);
        if (bad) return bad;
        i = at;
      } else if (y.kind === 'animal' && THEN_ANIMAL.test(s.slice(x.to, y.from))) {
        const bad = !other && misplaced(y, x.n, all);
        if (bad) return bad;
        i += 1;
      }
    }
  }
  return null;
}

/** "Qual é um exemplo de consumidor secundário?": o que vem logo antes do nível pedido. */
const ASKS = new RegExp(`(?:exemplos?(?:\\s+\\p{L}+)?\\s+de|(?<!\\p{L})(?:é|são|ocupam?(?:\\s+o)?|representam?|pertencem?\\s+ao|est(?:á|ão)\\s+no|(?:atuam?|classificad[oa]s?|considerad[oa]s?|funcionam?)(?:\\s+como)?|papel\\s+de))\\s+${ART}$`, 'iu');
const PLAIN_ASK = new Set('qual quais quem e sao dos das de do da um uma o a os as no na em animal animais organismo organismos ser seres vivo vivos opcao opcoes alternativa alternativas abaixo seguinte seguintes destes desses exemplo exemplos tipico tipicos classico comum representa ocupa consumidor consumidores primario primarios produtor produtores herbivoro herbivoros primeiro segundo nivel trofico cadeia teia alimentar pode ser considerado classificado como'.split(' '));

/** A resposta certa põe o ser vivo no nível errado, ou outra opção também serve. */
export function optionSlip(prompt: string, options: string[], right: number[], explanation = ''): string | null {
  const s = unifySymbols(prompt).replace(/\*\*|__/g, '');
  if (DOUBT.test(s.replace(/\?\s*$/, ''))) return null;
  // Cadeia desenhada: o lugar de cada um vem do desenho, e figureCheck.ts já confere.
  if (/esquema|figura|imagem|diagrama|desenho|ilustra/i.test(s)) return null;
  const all = `${s}\n${unifySymbols(explanation)}`;
  const levels = trophics(s);
  const said = animals(s);
  const only = (o: string) => { const t = unifySymbols(o); return /→|->|\d/.test(t) ? [] : animals(t.split(/,?\s(?:porque|pois|que)\s|\(/)[0]!); };
  if (levels.length && levels.every((l) => l.n === levels[0]!.n) && ASKS.test(s.slice(0, levels[0]!.from))) {
    const n = levels[0]!.n;
    for (const i of right) for (const a of trophics(options[i]!).length ? [] : only(options[i]!)) {
      const bad = misplaced(a, n, all);
      if (bad) return bad;
    }
    // Sem lugar nem cadeia no enunciado, "coelho" e "boi" são os dois consumidores primários.
    const plainAsk = (stripAccents(s).toLowerCase().match(/[a-z]+/g) ?? []).every((w) => PLAIN_ASK.has(w));
    const also = plainAsk && right.length === 1 && options.some((o, i) => {
      const [a, ...more] = only(o);
      return !right.includes(i) && a && !a.rat && !more.length && a.ranks.length === 1 && a.ranks[0] === n && stripAccents(o).trim().split(/\s+/).length <= 2;
    });
    if (also) return 'mais de uma opção está certa';
  }
  // "Qual é o nível trófico do coelho?", sem falar de quem come ou é comido.
  const names = new Set(said.map((a) => a.name.replace(/s$/, '')));
  if (names.size === 1 && !levels.length && /n[ií]ve(?:l|is)|classific|papel|posi[çc]|consumidor|ocupa|considerad/i.test(s) && !/(?<!\p{L})(?:quem|com[ei]\p{L}*|ca[çc]a\p{L}*|predador\p{L}*|presa\p{L}*|aliment(?!ar(?!\p{L}))\p{L}*|energia|acima|abaixo d\p{L}+|anterior|seguinte ao)(?!\p{L})/iu.test(s)) {
    for (const i of right) {
      const t = trophics(options[i]!);
      const bad = t.length === 1 || (t.length === 2 && t[0]!.n === t[1]!.n) ? misplaced(said[0]!, t[0]!.n, all) : null;
      if (bad) return bad;
    }
  }
  return null;
}

/** A frase já com as lacunas preenchidas. */
export const fillSlip = (template: string, answers: string[], context = ''): string | null =>
  animalSlip(template.replace(/\{\{(\d+)\}\}/g, (_, i: string) => answers[Number(i)] ?? ''), context);

/** Pares "Coelho" ↔ "Consumidor primário". Numa associação, o rato pode vir depois do gafanhoto: ele fica de fora. */
export function matchSlip(pairs: { left: string; right: string }[], context = ''): string | null {
  for (const { left, right } of pairs) for (const [a, b] of [[left, right], [right, left]] as const) {
    const [who, ...more] = trophics(a).length ? [] : animals(unifySymbols(a));
    const t = trophics(unifySymbols(b));
    if (!who || more.length || who.rat || t.length !== 1 || animals(b).length || /com[ei]|aliment/i.test(`${a} ${b}`)) continue;
    const bad = misplaced(who, t[0]!.n, context);
    if (bad) return bad;
  }
  return null;
}
