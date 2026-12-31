/**
 * Nomes e apelidos: aceita qualquer apelido, só recusa o que é ofensivo (palavrão, xingamento,
 * ódio). Confere ignorando acento, maiúscula, letra esticada e troca de letra por número.
 *
 * O servidor confere com as MESMAS listas: public.is_offensive_name, na migração
 * supabase/migrations/20270105000000_nomes_ofensivos.sql. Mudou uma lista aqui? Crie uma migração com a
 * função nova. O teste names.test.ts falha enquanto as duas estiverem diferentes.
 */
import { t } from './i18n';

// Só contam como palavra inteira: siglas e palavras curtas que aparecem dentro de nomes de verdade.
// Sobrenomes como Pinto e Veado não entram.
export const SHORT = [
  'cu', 'pau', 'pica', 'rola', 'puta', 'puto', 'foda', 'foder', 'fuder', 'fdp', 'vsf', 'pqp', 'tnc', 'krl', 'crl', 'krlh', 'crlh', 'kct', 'pnc', 'bct',
  'xota', 'xana', 'cuzao', 'anus', 'nazi', 'kkk', 'cum', 'fag', 'shit', 'fuck', 'dick', 'cunt', 'bicha', 'corno', 'macaco', 'macaca', 'crioulo', 'tiziu',
];
// Contam mesmo grudadas em outras letras ("joaoidiota", "vtnc123"), mas sempre dentro de uma palavra só:
// juntar palavras vizinhas recusava "Flávia dos Santos" (viado) e "Silva Dias" (vadia).
export const LONG = [
  'vtnc', 'vtmnc', 'vtnoc', 'vtmnoc', 'tmnc', 'vsfd', 'tomarnocu', 'tomanocu', 'quepariu',
  'caralho', 'buceta', 'boceta', 'porra', 'merda', 'bosta', 'cacete', 'arrombad', 'desgraca', 'fodase', 'fodido', 'fudido', 'sefoder', 'sefuder',
  'filhodaputa', 'filhadaputa', 'vagabund', 'piranha', 'vadia', 'putinha', 'punheta', 'siririca', 'xoxota', 'piroca',
  'viado', 'baitola', 'sapatao', 'traveco', 'nazista',
  'hitler', 'suastica', 'retardad', 'mongoloide', 'aleijad', 'idiota', 'imbecil', 'otario', 'babaca',
  'escroto', 'estupr', 'pedofil', 'nigger', 'nigga', 'faggot', 'bitch', 'whore', 'pussy', 'asshole', 'bastard', 'motherfuck',
];
// Nomes e sobrenomes de verdade (Censo 2022) que batem com as listas acima só por acaso.
export const REAL_NAMES = [
  'lotario', 'clotario', 'bolotario', 'botario', 'notario', 'schittler', 'porral', 'alvadia', 'avadia', 'niviadonski', 'nieviadonski', 'neviadonski',
  'babacar', 'almerda', 'rolla', 'nazzi', 'picca', 'pirocca', 'xotta',
];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', '$': 's', '!': 'i' };

// Cada letra pode vir esticada ("vtnccc"); letra dobrada na lista precisa vir dobrada ("porra", não "Porangaba").
const pattern = (words: string[]) => words.map((w) => w.replace(/./g, '$&+')).join('|');
const SHORT_RE = new RegExp(`(^| )(${pattern(SHORT)})( |$)`);
const LONG_RE = new RegExp(`(${pattern(LONG)})`);

const REAL_NAMES_RE = new RegExp(`\\b(${REAL_NAMES.join('|')})\\b`, 'g');

const lettersOnly = (s: string) => s.replace(/[^a-z]+/g, ' ').trim();

/** As leituras possíveis do nome: com número no lugar de letra ("c4ralho") e com número solto ("vtnc123"). */
export function nameReadings(s: string): string[] {
  const plain = s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return [lettersOnly(plain.replace(/[0134578@$!]/g, (c) => LEET[c] ?? c)), lettersOnly(plain)];
}

export function isOffensiveName(name: string): boolean {
  return nameReadings(name).some((reading) => {
    const n = reading.replace(REAL_NAMES_RE, '');
    // "v.t.n.c" vira "vtnc". Só vale para LONG: as iniciais de "Ana C. U. Silva" não são palavrão.
    return SHORT_RE.test(n) || LONG_RE.test(n.replace(/\b([a-z]) (?=[a-z]\b)/g, '$1'));
  });
}

/** Mensagem para mostrar, ou null se o nome pode. */
export function nameProblem(name: string): string | null {
  if (!name.trim()) return null;
  return isOffensiveName(name) ? t('Esse nome tem palavras ofensivas. Escolha outro nome ou apelido.') : null;
}
