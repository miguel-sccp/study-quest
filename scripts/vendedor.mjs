// Vendedor dos Termos de Uso: lê apps/site/vendedor.txt e põe nome, CNPJ e endereço em termos.html.
//   node scripts/vendedor.mjs --check            só confere (CI)
//   node scripts/vendedor.mjs site-out/termos.html   confere e preenche a cópia que vai pro ar
// Para com erro se faltar campo ou se o CNPJ não for válido: assim os Termos não vão pro ar incompletos.
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../apps/site/vendedor.txt', import.meta.url);
const fields = {};
for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
  const m = /^\s*(nome|cnpj|endereco)\s*:(.*)$/.exec(line);
  if (m) fields[m[1]] = m[2].trim();
}

export function cnpjValido(v) {
  const d = String(v).replace(/\D/g, '');
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const dig = (n) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const s = pesos.reduce((acc, p, i) => acc + Number(d[i]) * p, 0) % 11;
    return s < 2 ? 0 : 11 - s;
  };
  return dig(12) === Number(d[12]) && dig(13) === Number(d[13]);
}
const formatCnpj = (v) => String(v).replace(/\D/g, '').replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const erros = [];
for (const k of ['nome', 'cnpj', 'endereco']) if (!fields[k]) erros.push(`falta o campo "${k}"`);
if (fields.cnpj && !cnpjValido(fields.cnpj)) erros.push('o CNPJ não é válido (confira os 14 números)');
if (erros.length) {
  console.error(`apps/site/vendedor.txt: ${erros.join('; ')}. Os Termos de Uso não podem ir pro ar assim.`);
  process.exit(1);
}

const alvo = process.argv[2];
if (alvo && alvo !== '--check') {
  let html = readFileSync(alvo, 'utf8');
  const troca = { '{{VENDEDOR_NOME}}': esc(fields.nome), '{{VENDEDOR_CNPJ}}': formatCnpj(fields.cnpj), '{{VENDEDOR_ENDERECO}}': esc(fields.endereco) };
  for (const [k, v] of Object.entries(troca)) {
    if (!html.includes(k)) { console.error(`${alvo}: não achei ${k}.`); process.exit(1); }
    html = html.split(k).join(v);
  }
  writeFileSync(alvo, html);
}
console.log('Vendedor dos Termos: ok.');
