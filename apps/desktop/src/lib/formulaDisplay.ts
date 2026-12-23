/**
 * Como mostrar o cartão "Fórmula" das lições.
 *
 * A IA às vezes manda um comando ou código (ex.: `javac NomeDoArquivo.java`) como "fórmula".
 * Desenhado como conta (KaTeX), vira letras de matemática em itálico, coladas e enormes.
 * Esses casos são mostrados como código, em letra de máquina, quebrando a linha se precisar.
 */

const MATH_WORDS = new Set(['sin', 'sen', 'cos', 'tan', 'tg', 'cot', 'cotg', 'sec', 'csc', 'cossec', 'log', 'ln', 'lim', 'max', 'min', 'exp', 'mod', 'det', 'mdc', 'mmc']);

/** True quando o texto parece comando/código, não uma conta em LaTeX. */
export function formulaLooksLikeCode(src: string): boolean {
  const s = src.trim();
  if (!s) return false;
  // Comandos do LaTeX, potência, índice ou chaves: é matemática.
  if (/[\\^_{}]/.test(s)) return false;
  // Arquivo com extensão (NomeDoArquivo.java), opção de comando (--version), fim com ";" ou chamada como print(...).
  if (/[A-Za-z]\w*\.[A-Za-z]{1,6}\b/.test(s) || /(^|\s)--?[A-Za-z]/.test(s) || /;\s*$/.test(s)) return true;
  const call = s.match(/\b([A-Za-z_]\w{2,})\s*\(/);
  if (call?.[1] && !MATH_WORDS.has(call[1].toLowerCase())) return true;
  // Várias palavras sem sinal de igual (ex.: "git commit -m"): comando, não conta.
  if (/[=<>≤≥≠]/.test(s)) return false;
  const words = s.split(/\s+/);
  return words.length >= 2 && words.some((w) => /^[A-Za-zÀ-ú]{3,}$/.test(w) && !MATH_WORDS.has(w.toLowerCase()));
}

/** LaTeX de um símbolo da legenda: palavras inteiras (ex.: "massa") ficam em letra normal, não em itálico colado. */
export function symbolTex(symbol: string): string {
  const s = symbol.trim();
  if (/^[A-Za-zÀ-ú]{3,}$/.test(s) && !MATH_WORDS.has(s.toLowerCase())) return `\\text{${s}}`;
  return s;
}
