/**
 * Nomes e apelidos: aceita qualquer apelido, só recusa o que é ofensivo (palavrão, xingamento,
 * ódio). Confere ignorando acento, maiúscula, letras repetidas e troca de letra por número.
 */
import { t } from './i18n';

// Palavras curtas ou que também são sobrenome/apelido comum dentro de outra palavra: só contam como
// palavra inteira. Sobrenomes como Pinto e Veado não entram: são nomes de verdade.
const SHORT = ['cu', 'pau', 'pica', 'rola', 'puta', 'puto', 'foda', 'fdp', 'vsf', 'pqp', 'tnc', 'krl', 'crl', 'kct', 'pnc', 'bct', 'xota', 'xana', 'cuzao', 'anus', 'nazi', 'kkk', 'cum', 'fag', 'shit', 'fuck', 'dick', 'cunt', 'bicha', 'corno', 'macaco', 'macaca', 'crioulo', 'tiziu'];
// Palavras longas: contam mesmo grudadas em outras ("joaoidiota").
const LONG = [
  'caralho', 'buceta', 'boceta', 'porra', 'merda', 'bosta', 'cacete', 'arrombad', 'desgraca', 'fodase', 'fodido', 'foder',
  'filhodaputa', 'filhadaputa', 'vagabund', 'piranha', 'vadia', 'putinha', 'punheta', 'siririca', 'xoxota', 'piroca',
  'viado', 'baitola', 'sapatao', 'traveco', 'nazista',
  'hitler', 'suastica', 'retardad', 'mongoloide', 'aleijad', 'idiota', 'imbecil', 'otario', 'babaca',
  'escroto', 'estupr', 'pedofil', 'nigger', 'nigga', 'faggot', 'bitch', 'whore', 'pussy', 'asshole', 'bastard', 'motherfuck',
];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', '$': 's', '!': 'i' };

export function normalizeName(s: string): string {
  return s
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[0134578@$!]/g, (c) => LEET[c] ?? c)
    .replace(/[^a-z\s]/g, ' ')
    .replace(/(.)\1+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

const SHORT_N = SHORT.map(normalizeName);
const LONG_N = LONG.map(normalizeName);

export function isOffensiveName(name: string): boolean {
  const n = normalizeName(name);
  if (!n) return false;
  const words = n.split(' ');
  if (words.some((w) => SHORT_N.includes(w))) return true;
  const glued = n.replace(/ /g, '');
  return LONG_N.some((w) => glued.includes(w));
}

/** Mensagem para mostrar, ou null se o nome pode. */
export function nameProblem(name: string): string | null {
  if (!name.trim()) return null;
  return isOffensiveName(name) ? t('Esse nome tem palavras ofensivas. Escolha outro nome ou apelido.') : null;
}
