/** Text helpers used by grading. Language-aware for Portuguese (accents are optional). */

export function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Normalizes free text for comparison: case, accents, spacing and edge punctuation. */
export function normalizeText(s: string, opts: { caseSensitive?: boolean; keepAccents?: boolean } = {}): string {
  let t = s.normalize('NFC').trim();
  if (!opts.keepAccents) t = stripAccents(t);
  if (!opts.caseSensitive) t = t.toLocaleLowerCase('pt-BR');
  t = t
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .replace(/^[\s"'.,;:!?()]+|[\s"'.,;:!?()]+$/g, '');
  // Drop leading articles that do not change meaning ("a mitocôndria" == "mitocôndria").
  t = t.replace(/^(o|a|os|as|um|uma|the|an?)\s+/, '');
  return t;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
    }
    prev = cur;
  }
  return prev[b.length]!;
}

/** Number of typos tolerated for an expected answer of this length. */
export function typoBudget(expected: string): number {
  const n = expected.length;
  if (n < 5) return 0;
  if (n < 10) return 1;
  return 2;
}

export type TextMatch = 'exact' | 'typo' | 'none';

export function matchText(given: string, accepted: string[], caseSensitive = false): { match: TextMatch; expected?: string } {
  const g = normalizeText(given, { caseSensitive });
  if (!g) return { match: 'none' };
  let typo: string | undefined;
  for (const a of accepted) {
    const e = normalizeText(a, { caseSensitive });
    if (g === e) return { match: 'exact', expected: a };
    // Numbers must never be accepted with "typos" (12 vs 13).
    if (!typo && !/\d/.test(e) && levenshtein(g, e) <= typoBudget(e)) typo = a;
  }
  return typo ? { match: 'typo', expected: typo } : { match: 'none' };
}

const SUPERSCRIPT: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };

/**
 * Parses a number typed by a student. Accepts `3,14`, `3.14`, `1.234,5`, `1/2`, `-3/4`,
 * `2,5e3`, `2,5 × 10^3`, `2.5x10⁻³`, `50%` and a trailing unit (`9,8 m/s²`).
 * Returns `null` when the text is not a number.
 */
export function parseNumber(input: string): number | null {
  let s = input.trim().replace(/\s+/g, ' ');
  if (!s) return null;
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (m) => '^' + [...m].map((c) => SUPERSCRIPT[c]).join(''));
  s = s.replace(/−/g, '-');

  let percent = false;
  const pct = s.match(/^(.*?)\s*%$/);
  if (pct) {
    percent = true;
    s = pct[1]!;
  }

  // Mantissa × 10^exp
  const sci = s.match(/^([-+]?[\d.,]+)\s*(?:[x×*·]\s*10\s*\^\s*\(?([-+]?\d+)\)?)/i);
  if (sci) {
    const m = parseDecimal(sci[1]!);
    if (m === null) return null;
    return finish(m * Math.pow(10, Number(sci[2])), percent);
  }

  const frac = s.match(/^([-+]?\d+)\s*\/\s*(\d+)\b/);
  if (frac) {
    const d = Number(frac[2]);
    if (d === 0) return null;
    return finish(Number(frac[1]) / d, percent);
  }

  const e = s.match(/^([-+]?[\d.,]+)e([-+]?\d+)\b/i);
  if (e) {
    const m = parseDecimal(e[1]!);
    if (m === null) return null;
    return finish(m * Math.pow(10, Number(e[2])), percent);
  }

  const plain = s.match(/^([-+]?[\d.,]*\d)(?:\s*[^\d\s.,].*)?$/);
  if (!plain) return null;
  const v = parseDecimal(plain[1]!);
  return v === null ? null : finish(v, percent);
}

function finish(v: number, percent: boolean): number {
  return percent ? v / 100 : v;
}

/** Decides between `,` and `.` as decimal separator (pt-BR uses comma). */
function parseDecimal(raw: string): number | null {
  let s = raw;
  const sign = s.startsWith('-') ? -1 : 1;
  s = s.replace(/^[-+]/, '');
  const commas = (s.match(/,/g) ?? []).length;
  const dots = (s.match(/\./g) ?? []).length;
  if (commas && dots) {
    // The last separator is the decimal one.
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (commas === 1) {
    s = s.replace(',', '.');
  } else if (commas > 1) {
    s = s.replace(/,/g, '');
  } else if (dots > 1) {
    s = s.replace(/\./g, '');
  } else if (dots === 1 && /^\d{1,3}\.\d{3}$/.test(s)) {
    // "1.234" is ambiguous; in pt-BR it is a thousands separator.
    s = s.replace('.', '');
  }
  if (!/^\d*\.?\d+$|^\d+\.?$/.test(s)) return null;
  const v = Number(s);
  return Number.isFinite(v) ? sign * v : null;
}
