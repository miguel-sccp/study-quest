// Acha as frases da interface marcadas com t(), tn() e tk() em src/ e confere os dicionários.
//   node scripts/i18n-extract.mjs            → lista as frases (JSON)
//   node scripts/i18n-extract.mjs --check    → mostra o que falta ou sobra em cada idioma
//   node scripts/i18n-extract.mjs --missing en → JSON só com as frases sem tradução em inglês
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const STR = String.raw`'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"`;
const RE_T = new RegExp(String.raw`\b(?:t|tk)\(\s*(?:${STR})`, 'g');
const RE_TN = new RegExp(String.raw`\btn\(\s*[^,()]+(?:\([^()]*\))?[^,()]*,\s*(?:${STR})\s*,\s*(?:${STR})`, 'g');

const unescape = (s) => s.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|.)/g, (_, c) => {
  if (c[0] === 'u' && c.length > 1) return String.fromCodePoint(parseInt(c.replace(/[u{}]/g, ''), 16));
  return { n: '\n', t: '\t' }[c] ?? c;
});

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== 'locales') walk(p, out); }
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name) && name !== 'i18n.ts') out.push(p);
  }
  return out;
}

export function extractKeys(root = ROOT) {
  const keys = new Set();
  for (const file of walk(root)) {
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(RE_T)) keys.add(unescape(m[1] ?? m[2]));
    for (const m of src.matchAll(RE_TN)) {
      keys.add(unescape(m[1] ?? m[2]));
      keys.add(unescape(m[3] ?? m[4]));
    }
  }
  return [...keys].filter((k) => k.trim()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

const vars = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

export function checkLocale(lang, keys = extractKeys(), root = ROOT) {
  const dict = JSON.parse(readFileSync(join(root, 'locales', `${lang}.json`), 'utf8'));
  const missing = keys.filter((k) => !(k in dict) || !String(dict[k]).trim());
  const set = new Set(keys);
  const extra = Object.keys(dict).filter((k) => !set.has(k));
  const badVars = keys.filter((k) => k in dict && vars(k) !== vars(dict[k]));
  return { missing, extra, badVars };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const keys = extractKeys();
  const i = process.argv.indexOf('--missing');
  if (process.argv.includes('--check')) {
    for (const lang of ['en', 'es']) {
      const r = checkLocale(lang, keys);
      console.log(`${lang}: ${keys.length} frases, faltam ${r.missing.length}, sobram ${r.extra.length}, variáveis erradas ${r.badVars.length}`);
      for (const k of r.badVars) console.log('  variáveis:', JSON.stringify(k));
    }
  } else if (i > 0) {
    const r = checkLocale(process.argv[i + 1], keys);
    console.log(JSON.stringify(r.missing, null, 1));
  } else console.log(JSON.stringify(keys, null, 1));
}
