// Confere que nenhuma página do site (apps/site/*.html) tem um campo por preencher, como {{NOME}}.
// Roda no CI ("Páginas do site sem campo vazio"): se achar, fica vermelho e diz onde.
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('../apps/site/', import.meta.url);
const achados = [];
for (const f of readdirSync(dir).filter((n) => n.endsWith('.html'))) {
  readFileSync(new URL(f, dir), 'utf8').split('\n').forEach((linha, i) => {
    if (/\{\{[^}]*\}\}/.test(linha)) achados.push(`${f}:${i + 1}`);
  });
}
if (achados.length) {
  console.error(`Campo por preencher em: ${achados.join(', ')}`);
  process.exit(1);
}
console.log('Páginas do site: nenhum campo por preencher.');
