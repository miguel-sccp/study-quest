/**
 * Revisão do texto que a IA devolve, antes de salvar: deixa as contas no formato que o app desenha
 * ($...$ e $$...$$) e conserta o JSON quando a IA escreve LaTeX sem escapar a barra.
 * Sem isso, as fórmulas apareciam como "código bugado" na lição.
 */

/** Comandos LaTeX que começam com b, f, n, r ou t (letras que o JSON entende como \b, \f, \n, \r, \t). */
const LATEX_BFNRT = new Set([
  'bar', 'beta', 'begin', 'binom', 'bigg', 'big', 'boxed', 'bot', 'bullet', 'bmod',
  'frac', 'forall', 'flat',
  'neq', 'ne', 'nabla', 'nu', 'not', 'newline', 'ni', 'neg', 'nleq', 'ngeq',
  'rightarrow', 'right', 'rho', 'rm', 'rangle', 'rceil', 'rfloor',
  'times', 'text', 'textbf', 'textit', 'theta', 'tau', 'tan', 'tanh', 'to', 'tfrac', 'top', 'triangle', 'tilde',
]);

/**
 * Conserta barras dentro das strings do JSON: "\sqrt" (escape inválido) e "\frac" (que o JSON leria
 * como \f + "rac") viram "\\sqrt" e "\\frac". Escapes de verdade (\n, \", \\, \u00e9) ficam como estão.
 */
export function repairLatexEscapes(json: string): string {
  let out = '';
  let inString = false;
  for (let i = 0; i < json.length; i++) {
    const c = json[i]!;
    if (!inString) {
      if (c === '"') inString = true;
      out += c;
      continue;
    }
    if (c === '"') {
      inString = false;
      out += c;
      continue;
    }
    if (c === '\n') {
      out += '\\n'; // quebra de linha crua dentro do texto (comum em código): escapa
      continue;
    }
    if (c === '\r') continue;
    if (c === '\t') {
      out += '\\t';
      continue;
    }
    if (c !== '\\') {
      out += c;
      continue;
    }
    const next = json[i + 1] ?? '';
    if (next === '"' || next === '\\' || next === '/') {
      out += c + next;
      i++;
      continue;
    }
    if (next === 'u' && /^[0-9a-fA-F]{4}$/.test(json.slice(i + 2, i + 6))) {
      out += c;
      continue;
    }
    if (next !== '' && 'bfnrt'.includes(next)) {
      const word = /^[a-zA-Z]+/.exec(json.slice(i + 1))?.[0] ?? '';
      out += LATEX_BFNRT.has(word) ? '\\\\' : '\\';
      continue;
    }
    // Qualquer outro caractere depois da barra não é escape de JSON: é LaTeX (\sqrt, \cdot, \alpha, \(, \[).
    out += '\\\\';
  }
  return out;
}

const looksLikeMath = (s: string) => /\\[a-zA-Z]+|\^|_\{|\\[{}]/.test(s) && !/;|=>|\b(def|print|return|function|const|let|var)\b/.test(s);

/** Coloca as contas no formato do app. Só para textos mostrados ao aluno, nunca para respostas corrigidas. */
export function tidyMath(text: string): string {
  if (!text) return text;
  let s = text;
  // Bloco de código marcado como fórmula, ou bloco sem linguagem que só tem uma fórmula.
  s = s.replace(/```[ \t]*(latex|tex|math|katex)?[ \t]*\n?([\s\S]*?)```/gi, (all, lang: string | undefined, body: string) => {
    const b = body.trim().replace(/^\$+|\$+$/g, '').trim();
    if (!b) return all;
    if (lang || (looksLikeMath(b) && b.split('\n').length <= 3)) return `\n$$\n${b}\n$$\n`;
    return all;
  });
  // \[ ... \] e \( ... \) viram $$...$$ e $...$.
  s = s.replace(/\\\[([\s\S]+?)\\\]/g, (_, b: string) => `\n$$\n${b.trim()}\n$$\n`);
  s = s.replace(/\\\(([\s\S]+?)\\\)/g, (_, b: string) => `$${b.trim()}$`);
  // Fórmula entre crases (`x^2`, `\frac{a}{b}`) vira fórmula de verdade.
  s = s.replace(/(?<!`)`([^`\n]{1,200})`(?!`)/g, (all, b: string) => (looksLikeMath(b) ? `$${b.trim().replace(/^\$+|\$+$/g, '')}$` : all));
  // Dinheiro: "R$ 10" não pode abrir uma fórmula.
  s = s.replace(/R\$(?=\s?\d)/g, 'R\\$');
  return s.replace(/\n{3,}/g, '\n\n').trim();
}
