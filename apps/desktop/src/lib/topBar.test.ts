import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = new URL('../../', import.meta.url);
const boot = readFileSync(new URL('public/tema.js', root), 'utf8');
const css = readFileSync(new URL('src/styles.css', root), 'utf8');
const html = readFileSync(new URL('index.html', root), 'utf8');

/** Roda o tema.js com um navegador de mentira e devolve o tema e a cor da barra. */
function abrir(salvo: string | null | Error, aparelhoEscuro: boolean) {
  const out: Record<string, string> = {};
  const el = { setAttribute: (k: string, v: string) => { out[k] = v; } };
  new Function('localStorage', 'matchMedia', 'document', boot)(
    { getItem: () => { if (salvo instanceof Error) throw salvo; return salvo; } },
    () => ({ matches: aparelhoEscuro }),
    { documentElement: el, querySelector: () => el },
  );
  return out;
}
const escuro = { 'data-theme': 'dark', content: /--color-ink-900: (#\w+)/.exec(css)![1]! };
const claro = { 'data-theme': 'light', content: /data-theme='light'\] \{[^}]*--color-ink-900: (#\w+)/.exec(css)![1]! };

describe('tema antes da primeira pintura (public/tema.js)', () => {
  it('usa o tema escolhido no app, não o do aparelho', () => {
    expect(abrir('dark', false)).toEqual(escuro);
    expect(abrir('light', true)).toEqual(claro);
  });
  it('automático segue o aparelho', () => {
    expect(abrir('system', true)).toEqual(escuro);
    expect(abrir('system', false)).toEqual(claro);
  });
  it('sem escolha, com valor estranho ou sem armazenamento, abre no claro', () => {
    for (const v of [null, 'roxo', new Error('bloqueado')]) expect(abrir(v, true)).toEqual(claro);
  });
  it('o index.html carrega o tema.js antes do app e tem uma meta só, sem "media"', () => {
    expect(html.indexOf('src="/tema.js"')).toBeGreaterThan(html.indexOf('name="theme-color"'));
    expect(html.indexOf('src="/tema.js"')).toBeLessThan(html.indexOf('src="/src/main.tsx"'));
    expect(html.match(/<meta name="theme-color"[^>]*>/g)).toEqual(['<meta name="theme-color" content="#ffffff" />']);
  });
});
