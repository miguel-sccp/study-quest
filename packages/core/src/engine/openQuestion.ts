import type { EssayQ, Question } from '../domain/types';
import { pureNumber } from './answerText';
import { normalizeText } from './text';

/**
 * Pergunta que pede explicação ("Como a ATP sintase gera ATP?") não tem uma palavra certa: comparar o
 * texto com "rotor" recusava resposta boa. Essas viram dissertativa: o aluno escreve, vê a resposta
 * esperada e diz quanto acertou, sem gastar outro pedido à IA.
 */

const NAMED = /^como (?:e|sao|era|eram|se)?\s*(?:chama|conhecid|denominad|escrev|le\b|represent|simboliz|abrevi)|^como (?:chamamos|se chama|denominamos)/;
const EXPLAIN = /(?:^|[.:?!]\s+|, )(?:como|por ?que|explique|descreva|justifique|comente|compare|discuta|analise|diferencie|relacione)\b/;
const ABOUT = /\bqua(?:l|is) (?:e|sao|foi|foram|era|eram|seria)? ?(?:[ao]s? )?(?:principa(?:l|is) )?(?:relac(?:ao|oes)|diferencas?|importancia|papel|papeis|func(?:ao|oes)|objetivos?|finalidades?|consequencias?|efeitos?|impactos?|vantage(?:m|ns)|desvantage(?:m|ns)|motivos?|significado|ideia)\b/;
const HAPPENS = /(?:^|\bo )que (?:acontece|ocorre|aconteceu|ocorreu|significa|significou|causa|causou|diferencia|faz)\b/;

/** O enunciado pede uma explicação, e não um nome, termo ou número? */
export function asksExplanation(prompt: string, accepted: string): boolean {
  if (pureNumber(accepted) || /^[^\p{L}]*$/u.test(accepted) || /[=^\\]/.test(accepted)) return false;
  // Resposta em frase: ninguém escreve igualzinho.
  if (accepted.trim().split(/\s+/).length > 5) return true;
  const p = normalizeText(prompt);
  if (NAMED.test(p) || /\b(?:em uma palavra|qual (?:o )?(?:nome|termo)|que nome|funcao (?:f|g|h|afim|quadratica|real|dada|exponencial|matematica)\b)/.test(p)) return false;
  return EXPLAIN.test(p) || ABOUT.test(p) || HAPPENS.test(p);
}

export const isUnfairShortAnswer = (q: Question): boolean => q.type === 'short_answer' && q.origin === 'ai' && asksExplanation(q.prompt, q.accepted[0] ?? '');

/** A mesma questão, com o aluno comparando a própria resposta. Sem explicação para comparar, null. */
export function asSelfCheck(q: Question): EssayQ | null {
  if (q.type !== 'short_answer') return null;
  const { accepted, requiredKeywords: _k, caseSensitive: _c, type: _t, ...rest } = q;
  const main = accepted[0]!.trim();
  const said = q.explanation.trim();
  if (said.split(/\s+/).length < 5 && main.split(/\s+/).length < 5) return null;
  return { ...rest, type: 'essay', modelAnswer: said || main, rubric: [`Ideia principal: ${main}`], explanation: '' };
}

/** Questões antigas guardadas: as de explicação passam a ser conferidas pelo próprio aluno. */
export function withSelfCheck(qs: Question[]): Question[] {
  return qs.map((q) => (isUnfairShortAnswer(q) ? asSelfCheck(q) ?? q : q));
}
