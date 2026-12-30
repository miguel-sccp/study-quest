import { readablePowers } from '../engine/answerText';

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

/**
 * JSON válido, mas com LaTeX sem a barra dupla: "\frac" vira um caractere invisível + "rac" ao ler.
 * Aqui esses caracteres voltam a ser a barra e a letra. Quebras de linha e tabulações de verdade ficam.
 */
export function healLatexControls<T>(value: T): T {
  if (typeof value === 'string') return healString(value) as T;
  if (Array.isArray(value)) return value.map(healLatexControls) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, healLatexControls(v)])) as T;
  return value;
}

const TAB_COMMANDS = /\t(?=(?:ext(?:bf|it|rm)?|imes|heta|au|anh?|frac|riangle|ilde|op)(?![a-zA-Z]))/g;
const CR_COMMANDS = /\r(?=(?:ightarrow|ight|ho|angle|ceil|floor)(?![a-zA-Z]))/g;
const LF_COMMANDS = /\n(?=(?:eq|leq|geq|abla|otin|ewline)(?![a-zA-Z]))/g;

/** Espaço estreito que a IA põe no meio de nomes ("São Paulo" sai "SãoPaulo" na tela): vira espaço comum. Entre número e unidade fica. */
const THIN_BETWEEN_WORDS = /(?<=\p{L}[.,;:!?)"”’*_]*)[\u2009\u200a\u202f](?=["“‘(*_]*[\p{L}\d])/gu;

function healString(raw: string): string {
  const s = raw.replace(THIN_BETWEEN_WORDS, ' ');
  if (!/[\u0008\f\t\r\n]/.test(s)) return s;
  return s
    .replace(/\f(?=[a-zA-Z])/g, '\\f')
    .replace(/\u0008(?=[a-zA-Z])/g, '\\b')
    .replace(TAB_COMMANDS, '\\t')
    .replace(CR_COMMANDS, '\\r')
    .replace(LF_COMMANDS, '\\n');
}

const looksLikeMath = (s: string) => /\\[a-zA-Z]+|\^|_\{|\\[{}]/.test(s) && !/;|=>|\b(def|print|return|function|const|let|var)\b/.test(s);

/** Comandos que só existem em conta: fora de $...$, são fórmula que a IA esqueceu de marcar. */
const BARE_COMMAND =
  /\\(?:[dt]?frac|sqrt|cdot|times|div|pm|leq?|geq?|neq?|approx|equiv|infty|pi|alpha|beta|gamma|delta|Delta|theta|lambda|mu|sigma|omega|rho|vec|overline|mathrm|mathbf|mathbb|text|left|right|rightarrow|Rightarrow|to|sum|int|log|ln|sin|cos|tan|sen|circ|degree)(?![a-zA-Z])/;

/** Código e fórmulas já marcadas: pedaços do texto que não mudam. */
const PROTECTED = new RegExp(
  [
    '```[\\s\\S]*?(?:```|$)',
    '(?<!`)`[^`\\n]+`(?!`)',
    '(?<!\\\\)\\$\\$[\\s\\S]+?(?<!\\\\)\\$\\$',
    '(?<!\\\\)\\$(?!\\s?\\$)(?:\\\\.|[^$\\\\\\n]|\\n(?!\\n))+?(?<!\\\\)\\$',
  ].join('|'),
  'g',
);

function mapPlainText(s: string, fn: (text: string) => string): string {
  let out = '';
  let pos = 0;
  for (const m of s.matchAll(PROTECTED)) {
    out += fn(s.slice(pos, m.index)) + m[0];
    pos = m.index! + m[0].length;
  }
  return out + fn(s.slice(pos));
}

const OPERATOR = /^[=+\-−*/·×<>≤≥≈≠]+$/;
const isSpace = (p: string) => /^\s+$/.test(p);
/** Número, letra sozinha (menos "a", "e", "o", que são palavras) ou sinal: pode fazer parte da conta ao lado. */
const isMathToken = (p: string) => OPERATOR.test(p) || /^[-−+(]?\d[\d.,]*\)?$/.test(p) || /^[-−+(]?[b-df-np-zB-DF-NP-Z](?:_\w|\^\w|[²³])?\)?$/.test(p);
/** Divide em palavras sem quebrar dentro de chaves ("\text{ m s}"). */
const WORDS = /(?:\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}|[^\s{}])+|\s+|[{}]/g;

/** "\frac{3}{3+5} = 0,375" solto no texto vira $\frac{3}{3+5} = 0,375$. As palavras em volta ficam de fora. */
function wrapBareLatex(text: string): string {
  if (!BARE_COMMAND.test(text)) return text;
  return text.split('\n').map(wrapLine).join('\n');
}

function wrapLine(line: string): string {
  if (!BARE_COMMAND.test(line)) return line;
  const parts = line.match(WORDS) ?? [line];
  const math = parts.map((p) => BARE_COMMAND.test(p));
  const seeds = math.map((on, i) => (on ? i : -1)).filter((i) => i >= 0);
  for (const seed of seeds) {
    for (const d of [-1, 1]) {
      // Só estende se houver um sinal de operação no caminho, para não engolir números e palavras da frase.
      let last = seed;
      let operator = OPERATOR.test(parts[seed]!) || /^\\(?:times|cdot|div|pm|leq?|geq?|neq?|approx|equiv|rightarrow|Rightarrow|to)$/.test(parts[seed]!);
      let j = seed + d;
      while (j >= 0 && j < parts.length && (isSpace(parts[j]!) || isMathToken(parts[j]!) || math[j])) {
        if (OPERATOR.test(parts[j]!)) operator = true;
        if (!isSpace(parts[j]!)) last = j;
        j += d;
      }
      if (operator) for (let k = Math.min(seed, last); k <= Math.max(seed, last); k++) math[k] = true;
    }
  }
  let out = '';
  let i = 0;
  while (i < parts.length) {
    if (!math[i]) {
      out += parts[i++];
      continue;
    }
    let run = '';
    while (i < parts.length && math[i]) run += parts[i++];
    const end = /[.,;:!?]*$/.exec(run)![0];
    const body = run.slice(0, run.length - end.length);
    // Parêntese aberto na frase e fechado depois: fica fora da fórmula.
    const open = body.startsWith('(') && !body.includes(')') ? '(' : '';
    out += `${open}$${body.slice(open.length)}$${end}`;
  }
  return out;
}

/** Coloca as contas no formato do app. Só para textos mostrados ao aluno, nunca para respostas corrigidas. */
export function tidyMath(text: string): string {
  if (!text) return text;
  let s = healString(text);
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
  // Linha que é só "[ ax^{2}+bx+c=0 ]": fórmula que perdeu as barras no caminho.
  s = s.replace(/^[ \t]*\[\s+([^[\]\n]+?)\s+\]([.,;]?)[ \t]*$/gm, (all, b: string) => (looksLikeMath(b) ? `\n$$\n${b.trim()}\n$$\n` : all));
  // Fórmula entre crases (`x^2`, `\frac{a}{b}`) vira fórmula de verdade.
  s = s.replace(/(?<!`)`([^`\n]{1,200})`(?!`)/g, (all, b: string) => (looksLikeMath(b) ? `$${b.trim().replace(/^\$+|\$+$/g, '')}$` : all));
  // No meio da frase, só quando dentro dos colchetes tem comando de fórmula mesmo ("é [ ax^{2}+bx=0 ] e").
  s = mapPlainText(s, (plain) => plain.replace(/(?<![\w\]])\[ ([^[\]\n]*(?:[\^_]\{|\\[a-zA-Z]+)[^[\]\n]*?)([.,;]?) \](?!\()/g, (all, b: string) => (looksLikeMath(b) ? `$${b.trim()}$` : all)));
  // Dinheiro: "R$ 10" e "US$ 10" não podem abrir uma fórmula (e dentro de código fica como está).
  s = s.replace(/```[\s\S]*?(?:```|$)|(?<!`)`[^`\n]+`(?!`)|(?:R|US)\$(?=\s?\d)/g, (m) => (/^(?:R|US)\$$/.test(m) ? m.replace('$', '\\$') : m));
  s = mapPlainText(s, (plain) => wrapBareLatex(plain));
  // "5^{2}+12^{2}" sem cifrão: potência de número lê-se 5²+12².
  s = mapPlainText(s, readablePowers);
  // Espaço fino do LaTeX fora da fórmula ("942\,cm³") vira espaço, não vírgula.
  s = mapPlainText(s, (plain) => plain.replace(/(?<!\\)\\[,;:!](?=\S)/g, '\u202f'));
  return s.replace(/\n{3,}/g, '\n\n').trim();
}

// ── Lacunas dentro de fórmulas (questões "Complete") ─────────────────────────
//
// Formato fixo (o mesmo que o prompt pede à IA): fórmula entre $...$ e cada lacuna escrita como
// {{n}}, também dentro da fórmula. Ex.: "A função de agente é $\pi : {{0}} \rightarrow {{1}}$."
// A IA às vezes usa outros jeitos (\( \), \boxed{}, \square, ___); normalizeBlankTemplate converte
// tudo para esse formato antes de mostrar ou corrigir, para nunca aparecer código LaTeX na tela.

/** Pedaço de um modelo de lacunas: texto comum, fórmula (LaTeX sem $) ou a lacuna de índice `index`. */
export type BlankSegment =
  | { kind: 'text'; text: string }
  | { kind: 'math'; tex: string; display: boolean }
  | { kind: 'blank'; index: number };

const BLANK_MARK = /\{\{(\d+)\}\}/g;
/** Lacunas sem número que a IA às vezes escreve no lugar de {{n}}. */
const ANON_BLANK = new RegExp(
  [
    String.raw`\\(?:boxed|fbox)\s*\{(?:\s|\\[,;:! ]|\\q?quad|\\phantom\{[^{}]*\}|\\hspace\{[^{}]*\}|\\square|\\Box|\?|_+)*\}`,
    String.raw`\\underline\s*\{(?:\s|\\[,;:! ]|\\q?quad|\\phantom\{[^{}]*\}|\\hspace\{[^{}]*\}|\\_|_)*\}`,
    String.raw`\\text\s*\{\s*(?:\\_|_){3,}\s*\}`,
    String.raw`\\(?:square|Box)(?![a-zA-Z])`,
    String.raw`(?:\\_){3,}`,
    String.raw`_{3,}`,
  ].join('|'),
  'g',
);
/** Comandos que só "embrulham" a lacuna: \boxed{{{0}}} vira {{0}}. */
const BLANK_WRAPPER = /\\(?:boxed|fbox|text|textbf|textit|textrm|mathrm|mathbf|mathit|underline|square)\s*\{\s*(\{\{\d+\}\})\s*\}/g;

/**
 * Deixa o modelo de uma questão "Complete" no formato do app: fórmulas em $...$ e lacunas {{n}}.
 * Aceita \( \), \[ \], {{ 0 }}, \{\{0\}\}, \boxed{{{0}}}, e lacunas sem número (\boxed{}, \square, ___),
 * que recebem os números que faltam, na ordem em que aparecem. Com `blankCount`, só numera
 * lacunas sem número enquanto faltar alguma (um \square de verdade numa questão completa fica).
 */
export function normalizeBlankTemplate(template: string, blankCount?: number): string {
  if (!template) return template;
  let s = template;
  s = s.replace(/\\\[([\s\S]+?)\\\]/g, (_, b: string) => `$$${b.trim()}$$`);
  s = s.replace(/\\\(([\s\S]+?)\\\)/g, (_, b: string) => `$${b.trim()}$`);
  s = s.replace(/\\\{\s*\\\{\s*(\d+)\s*\\\}\s*\\\}/g, '{{$1}}');
  s = s.replace(/\{\{\s*(\d+)\s*\}\}/g, '{{$1}}');
  const used = new Set([...s.matchAll(BLANK_MARK)].map((m) => Number(m[1])));
  const limit = blankCount ?? Number.POSITIVE_INFINITY;
  let next = 0;
  s = s.replace(ANON_BLANK, (all) => {
    if (used.size >= limit) return all;
    while (used.has(next)) next++;
    used.add(next);
    return `{{${next}}}`;
  });
  for (let prev = ''; prev !== s; ) {
    prev = s;
    s = s.replace(BLANK_WRAPPER, '$1');
  }
  // Dinheiro: "R$ 10" e "US$ 10" não abrem fórmula.
  s = s.replace(/(R|US)\$(?=\s?\d)/g, '$1\\$');
  return s;
}

function pushText(out: BlankSegment[], raw: string) {
  const text = readablePowers(raw);
  if (!text) return;
  const last = out[out.length - 1];
  if (last?.kind === 'text') last.text += text;
  else out.push({ kind: 'text', text });
}

function splitAtBlanks(chunk: string, out: BlankSegment[], asMath: false | { display: boolean }) {
  let pos = 0;
  for (const m of chunk.matchAll(BLANK_MARK)) {
    const piece = chunk.slice(pos, m.index);
    if (asMath) {
      if (piece.trim()) out.push({ kind: 'math', tex: piece.trim(), display: asMath.display });
    } else pushText(out, piece);
    out.push({ kind: 'blank', index: Number(m[1]) });
    pos = m.index! + m[0].length;
  }
  const rest = chunk.slice(pos);
  if (asMath) {
    if (rest.trim()) out.push({ kind: 'math', tex: rest.trim(), display: asMath.display });
  } else pushText(out, rest);
}

/**
 * Quebra o modelo em texto, pedaços de fórmula e lacunas, para o app desenhar cada pedaço da
 * fórmula com KaTeX e pôr as caixas de resposta entre eles. Fórmula sem lacuna fica inteira.
 */
export function splitBlankTemplate(template: string, blankCount?: number): BlankSegment[] {
  const s = normalizeBlankTemplate(template, blankCount);
  const out: BlankSegment[] = [];
  let text = '';
  let i = 0;
  const flush = () => {
    splitAtBlanks(text, out, false);
    text = '';
  };
  while (i < s.length) {
    const c = s[i]!;
    if (c === '\\' && s[i + 1] === '$') {
      text += '$';
      i += 2;
      continue;
    }
    if (c === '$') {
      const display = s[i + 1] === '$';
      const open = display ? 2 : 1;
      let j = i + open;
      let end = -1;
      while (j < s.length) {
        if (s[j] === '\\') {
          j += 2;
          continue;
        }
        if (s[j] === '$' && (!display || s[j + 1] === '$')) {
          end = j;
          break;
        }
        j++;
      }
      const body = end > 0 ? s.slice(i + open, end) : '';
      if (end > 0 && body.trim()) {
        flush();
        splitAtBlanks(body, out, { display });
        i = end + open;
        continue;
      }
      text += s.slice(i, i + open);
      i += open;
      continue;
    }
    text += c;
    i++;
  }
  flush();
  return out;
}

const READABLE_SYMBOLS: Record<string, string> = {
  pi: 'π', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ',
  sigma: 'σ', tau: 'τ', phi: 'φ', varphi: 'φ', omega: 'ω', rho: 'ρ', eta: 'η', Delta: 'Δ', Sigma: 'Σ', Omega: 'Ω', Pi: 'Π',
  Gamma: 'Γ', Theta: 'Θ', Lambda: 'Λ', Phi: 'Φ',
  rightarrow: '→', to: '→', leftarrow: '←', gets: '←', Rightarrow: '⇒', implies: '⇒', Leftarrow: '⇐', leftrightarrow: '↔',
  Leftrightarrow: '⇔', iff: '⇔', mapsto: '↦',
  times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈',
  equiv: '≡', sim: '~', infty: '∞', in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', supset: '⊃', cup: '∪', cap: '∩',
  emptyset: '∅', varnothing: '∅', forall: '∀', exists: '∃', neg: '¬', lnot: '¬', land: '∧', wedge: '∧', lor: '∨', vee: '∨',
  sum: 'Σ', prod: 'Π', int: '∫', partial: '∂', nabla: '∇', sqrt: '√', circ: '°', degree: '°', ldots: '…', cdots: '⋯', dots: '…',
  langle: '⟨', rangle: '⟩', mid: '|', perp: '⊥', parallel: '∥', angle: '∠', triangle: '△', prime: '′',
};
const READABLE_SETS: Record<string, string> = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ' };

/**
 * Versão legível de um pedaço de LaTeX, para quando o KaTeX não consegue desenhar (pedaço quebrado
 * pela lacuna, como "\frac{" e "}{2}"). Troca comandos por símbolos e tira barras e chaves, para o
 * aluno nunca ver código.
 */
export function latexToReadable(tex: string): string {
  const kept: string[] = [];
  // \{ \} \$ \% … são caracteres de verdade: guardados antes de tirar as chaves.
  let s = tex.replace(/\\([{}$%&#_])/g, (_, c: string) => `\u0001${kept.push(c) - 1}\u0002`);
  s = s.replace(/\\mathbb\s*\{\s*([A-Z])\s*\}/g, (all, l: string) => READABLE_SETS[l] ?? l);
  s = s.replace(/\\[dt]?frac\s*/g, '');
  s = s.replace(/\}\s*\{/g, '/');
  s = s.replace(/\\(?:left|right|big|Big|bigg|Bigg)(?![a-zA-Z])\s*/g, '');
  s = s.replace(/\\(?:ce|text|textbf|textit|textrm|mathrm|mathbf|mathit|mathcal|mathsf|mathtt|boldsymbol|operatorname|vec|hat|bar|overline|underline|displaystyle|limits)(?![a-zA-Z])\s*/g, '');
  s = s.replace(/\\\\/g, ' ');
  s = s.replace(/\\[,;:! ]|\\q?quad(?![a-zA-Z])/g, ' ');
  s = s.replace(/\\([a-zA-Z]+)/g, (_, name: string) => READABLE_SYMBOLS[name] ?? name);
  s = s.replace(/[{}]/g, '').replace(/\\/g, '');
  s = s.replace(/\u0001(\d+)\u0002/g, (_, i: string) => kept[Number(i)] ?? '');
  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Modelo de lacunas como markdown para leitura (correção, resumo, tutor): fórmulas em $...$ e cada
 * lacuna trocada por um traço (dentro da fórmula, um traço do próprio LaTeX).
 */
export function blankTemplateToMarkdown(template: string, blankCount?: number, blank = '\\_\\_\\_\\_\\_'): string {
  return splitBlankTemplate(template, blankCount)
    .map((seg, i, all) => {
      if (seg.kind === 'text') return seg.text.replace(/\$/g, '\\$');
      if (seg.kind === 'math') return `$${seg.tex}$`;
      const inMath = all[i - 1]?.kind === 'math' || all[i + 1]?.kind === 'math';
      return inMath && blank.startsWith('\\_') ? '$\\underline{\\qquad}$' : blank;
    })
    .join('')
    .replace(/(?<!\\)\$\s*\$/g, ' ');
}

/** Modelo de lacunas em texto puro (resumo de uma linha): sem LaTeX, lacunas como ___. */
export function blankTemplateToPlain(template: string, blankCount?: number): string {
  return splitBlankTemplate(template, blankCount)
    .map((seg) => (seg.kind === 'text' ? seg.text : seg.kind === 'math' ? ` ${latexToReadable(seg.tex)} ` : '___'))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}
