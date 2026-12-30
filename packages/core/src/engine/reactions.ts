/**
 * Equações químicas escritas pela IA ("2 H₂O → 4 H⁺ + 4 e⁻ + O₂", "\ce{MnO4- + 5Fe^{2+} + 8H+ -> …}").
 * O app compara e confere sozinho; o que não dá para ler fica de fora, sem acusar.
 */

const TERM = String.raw`(?:\d+\s*)?(?:e|[A-Z][A-Za-z0-9()]*)(?:\^?\d*(?:\+(?=\s*(?:\+|→|[.,;:)]|$))|-))?`;
const REACTION = new RegExp(String.raw`(?<![\w^])${TERM}(?:\s*\+\s*${TERM}){0,7}\s*→\s*${TERM}(?:\s*\+\s*${TERM}){0,7}`, 'g');
const ONE = /^(\d+)?\s*(e|[A-Z][A-Za-z0-9()]*)(\^?\d*[+-])?$/;

/** Tira a roupa do LaTeX, do mhchem e dos índices, deixando "2H2O → 4H+ + 4e- + O2". */
function plain(text: string): string {
  return text
    .replace(/[₀-₉]/g, (c) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c)))
    .replace(/[⁰¹²³⁴-⁹⁺⁻]+/g, (m) => '^' + [...m].map((c) => (c === '⁺' ? '+' : c === '⁻' ? '-' : '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c))).join(''))
    .replace(/[−–]/g, '-')
    .replace(/[\u00a0\u2000-\u200a\u202f]/g, ' ')
    .replace(/\\(?:ce|text|mathrm|mathsf|rm)(?![a-zA-Z])/g, '')
    .replace(/\\[,;:! ]|\\q?quad(?![a-zA-Z])/g, ' ')
    .replace(/\\(?:long)?rightarrow(?![a-zA-Z])|\\to(?![a-zA-Z])|\\longrightarrow|-+>|⟶|⇌|<?=+>|\\rightleftharpoons/g, '→')
    .replace(/[{}$_*`]/g, '');
}

export interface Reaction { left: Map<string, number>; right: Map<string, number> }

/** "Fe" + "^2+" e "Fe2" + "+" são o mesmo íon: a chave é sempre "Fe^2+". */
function speciesKey(name: string, charge: string): string {
  const loose = charge && !charge.startsWith('^') ? /^([A-Z][a-z]?)(\d)$/.exec(name) : null;
  if (loose) return `${loose[1]}^${loose[2]}${charge}`;
  return charge ? `${name}^${charge.replace('^', '')}` : name;
}

function side(s: string): Map<string, number> | null {
  const out = new Map<string, number>();
  let rest = s.trim();
  while (rest) {
    const m = new RegExp(`^(${TERM})\\s*(?:\\+\\s*|$)`).exec(rest);
    const t = m && ONE.exec(m[1]!.trim());
    if (!t) return null;
    const key = speciesKey(t[2]!, t[3] ?? '');
    out.set(key, (out.get(key) ?? 0) + Number(t[1] ?? 1));
    rest = rest.slice(m![0].length);
  }
  return out.size ? out : null;
}

/** As equações que aparecem num texto. */
export function reactionsIn(text: string): Reaction[] {
  const out: Reaction[] = [];
  for (const m of plain(text).matchAll(REACTION)) {
    const [l, r] = m[0].split('→') as [string, string];
    const left = side(l);
    const right = side(r);
    if (left && right) out.push({ left, right });
  }
  return out;
}

/** O texto inteiro é uma equação? */
function wholeReaction(text: string): Reaction | null {
  const s = plain(text).trim().replace(/[.;]$/, '');
  const m = [...s.matchAll(REACTION)];
  return m.length === 1 && m[0]![0].trim() === s ? reactionsIn(s)[0] ?? null : null;
}

/** Mesma equação, mesmo com todos os coeficientes multiplicados (as duas estão balanceadas ou nenhuma está). */
export function sameReaction(a: string, b: string): boolean {
  const x = wholeReaction(a);
  const y = wholeReaction(b);
  if (!x || !y || x.left.size !== y.left.size || x.right.size !== y.right.size) return false;
  let ratio = 0;
  for (const side of ['left', 'right'] as const)
    for (const [k, n] of x[side]) {
      const m = y[side].get(k);
      if (!m) return false;
      ratio ||= n / m;
      if (Math.abs(n / m - ratio) > 1e-9) return false;
    }
  return true;
}

const ELEMENTS = new Set('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Cr Mn Fe Co Ni Cu Zn Br Ag Sn I Ba Au Hg Pb'.split(' '));

/** "Ca(OH)2" → { Ca: 1, O: 2, H: 2 }. Nome que não é fórmula (ADP, NADPH, Pi) devolve null. */
function atoms(species: string): Map<string, number> | null {
  const s = species.split('^')[0]!;
  if (s === 'e') return new Map();
  const stack: Map<string, number>[] = [new Map()];
  const re = /([A-Z][a-z]?)(\d*)|(\()|\)(\d*)/y;
  while (re.lastIndex < s.length) {
    const m = re.exec(s);
    if (!m) return null;
    if (m[1]) {
      if (!ELEMENTS.has(m[1])) return null;
      const top = stack.at(-1)!;
      top.set(m[1], (top.get(m[1]) ?? 0) + Number(m[2] || 1));
    } else if (m[3]) stack.push(new Map());
    else {
      const inner = stack.pop()!;
      const top = stack.at(-1);
      if (!top) return null;
      for (const [k, n] of inner) top.set(k, (top.get(k) ?? 0) + n * Number(m[4] || 1));
    }
    if (re.lastIndex === 0) return null;
  }
  return stack.length === 1 ? stack[0]! : null;
}

/** Equação em que os átomos não fecham. Só acusa quando os dois lados têm os mesmos elementos. */
export function unbalanced(r: Reaction): boolean {
  const count = (m: Map<string, number>): Map<string, number> | null => {
    const out = new Map<string, number>();
    for (const [species, n] of m) {
      const a = atoms(species);
      if (!a) return null;
      for (const [k, v] of a) out.set(k, (out.get(k) ?? 0) + v * n);
    }
    return out;
  };
  const l = count(r.left);
  const g = count(r.right);
  if (!l || !g || !l.size || l.size !== g.size || [...l.keys()].some((k) => !g.has(k))) return false;
  return [...l].some(([k, n]) => g.get(k) !== n);
}

const NAMES: [RegExp, string][] = [
  [/^agua\b/, 'H2O'], [/^(?:gas carbonico|dioxido de carbono|co2)\b/, 'CO2'], [/^glicose\b/, 'C6H12O6'], [/^(?:gas )?oxigenio\b/, 'O2'],
  [/^(?:gas )?hidrogenio\b/, 'H2'], [/^(?:gas )?nitrogenio\b/, 'N2'], [/^metano\b/, 'CH4'], [/^amonia\b/, 'NH3'],
];

/**
 * "Quantos elétrons são liberados por cada molécula de água?" com resposta 4, quando a equação é
 * 2 H₂O → 4 H⁺ + 4 e⁻ + O₂: a IA leu o coeficiente e esqueceu de dividir. Devolve o valor certo.
 */
export function perMoleculeSlip(prompt: string, answer: number, text: string): number | null {
  const p = prompt.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const m = /\b(?:por|de|para|a partir de|com)\s+(?:cada|uma|1)(?:\s+unica)?\s+molecula\s+de\s+(.+)$/i.exec(p) ?? /\bcada\s+molecula\s+de\s+(.+)$/i.exec(p);
  if (!m) return null;
  const name = m[1]!.toLowerCase();
  const formula = NAMES.find(([re]) => re.test(name))?.[1] ?? /^[A-Z][A-Za-z0-9()]*/.exec(plain(m[1]!))?.[0];
  if (!formula) return null;
  const before = plain(p.slice(0, m.index));
  const what = /eletron/i.test(before) ? 'e^-' : /proton|h\+|ions? hidrogenio/i.test(before) ? 'H^+' : /oxigenio|\bO2\b/i.test(before) ? 'O2' : /gas carbonico|dioxido|\bCO2\b/i.test(before) ? 'CO2' : /\bagua\b|H2O/i.test(before) ? 'H2O' : null;
  if (!what) return null;
  for (const r of reactionsIn(text)) {
    const base = r.left.get(formula);
    const got = r.right.get(what);
    if (base && base > 1 && got === answer) return got / base;
  }
  return null;
}
