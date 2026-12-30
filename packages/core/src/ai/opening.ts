import type { LessonSection } from '../domain/types';

/**
 * Toda lição começava igual: título "Objetivo da lição" e "Nesta lição você vai aprender o que é…".
 * O pedido à IA já proíbe; aqui sai o que escapar, e também nas lições que já estavam prontas.
 */
const STOCK_TITLE = /^(?:(?:o\s+)?objetivos?(?:\s+d[ae]\s+(?:li[çc][ãa]o|aula))?|introdu[çc][ãa]o|resumo\s+da\s+(?:li[çc][ãa]o|aula)|o que (?:voc[êe] )?vai aprender)\s*[:.]?$/i;
const STOCK_SENTENCE = /^(?:(?:n[ea]st[ae]\s+(?:li[çc][ãa]o|aula|t[óo]pico|unidade)|ao\s+final\s+d[ea]st[ae]\s+(?:li[çc][ãa]o|aula)|hoje)[,\s]|(?:voc[êe]\s+vai|vamos)\s+(?:aprender|estudar|ver|entender|descobrir|conhecer)(?!\p{L}))/iu;

/** A seção sem o título de sempre e sem a primeira frase de sempre. Se só havia essa frase, ela fica. */
export function withoutStockOpening(s: LessonSection): LessonSection {
  if (s.kind !== 'intro' && s.kind !== 'summary') return s;
  const title = s.title && STOCK_TITLE.test(s.title.trim()) ? undefined : s.title;
  let body = s.body;
  if (s.kind === 'intro') {
    const m = /^([\s\S]+?[.!?])\s+(?=\S)/.exec(body.trim());
    const rest = m ? body.trim().slice(m[0].length) : '';
    if (m && STOCK_SENTENCE.test(m[1]!.replace(/^[*_#\s]+/, '')) && rest.length >= 40) body = rest[0]!.toUpperCase() + rest.slice(1);
  }
  return title === s.title && body === s.body ? s : { ...s, title, body };
}
