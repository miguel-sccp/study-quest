import { devices, expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * A barra do navegador (em cima) acompanha o tema escolhido no app, não o do aparelho.
 * Duas partes: a cor em <meta name="theme-color"> (Safari até o iOS 18 e Chrome do Android) e a faixa fixa
 * que o Safari 26 em diante precisa ver para reler a cor. O Playwright não desenha a barra do navegador:
 * aqui se confere o que a página entrega a ele, e as prévias saem em test-results/previas-iphone/barra-*.png.
 */

const SHOTS = fileURLToPath(new URL('../test-results/previas-iphone/', import.meta.url));
const cores: Record<string, { barra: string; topo: string }> = {};

/** Cor que o navegador usa: a primeira meta theme-color cujo "media" vale agora. */
const barra = (page: Page) =>
  page.evaluate(() => {
    const m = Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')).find((x) => !x.media || matchMedia(x.media).matches);
    const s = document.createElement('span');
    s.style.color = m?.content ?? '';
    document.body.append(s);
    const c = getComputedStyle(s).color;
    s.remove();
    return c;
  });
/** Cor de fundo do topo do app: a barra do próprio app, ou a página nas telas sem ela. */
const topo = (page: Page) =>
  page.evaluate(() => {
    const bar = Array.from(document.querySelectorAll('div > a[aria-label="Ir para o início"]')).map((a) => a.parentElement!).find((d) => d.offsetHeight > 0);
    return getComputedStyle(bar ?? document.body).backgroundColor;
  });

async function confere(page: Page, nome: string) {
  await page.waitForTimeout(400);
  cores[nome] = { barra: await barra(page), topo: await topo(page) };
  await page.screenshot({ path: `${SHOTS}barra-${nome}.png` });
  writeFileSync(`${SHOTS}barra-cores.json`, JSON.stringify(cores, null, 1));
  expect.soft(cores[nome].barra, `${nome}: barra do navegador diferente do topo do app`).toBe(cores[nome].topo);
}

async function abrir(page: Page) {
  // Guarda cada faixa fixa do topo que entra no <body>, com a cor dela.
  await page.addInitScript(() => {
    const vistas: string[] = [];
    (window as unknown as { __faixas: string[] }).__faixas = vistas;
    new MutationObserver((ms) => {
      for (const m of ms) for (const n of Array.from(m.addedNodes)) {
        if (!(n instanceof HTMLElement) || n.parentElement !== document.body) continue;
        const s = getComputedStyle(n);
        const r = n.getBoundingClientRect();
        if (s.position === 'fixed' && r.top === 0 && r.height > 10 && r.height < 40 && r.width >= innerWidth) vistas.push(s.backgroundColor);
      }
    }).observe(document, { childList: true, subtree: true });
  });
  mkdirSync(SHOTS, { recursive: true });
  await page.goto('/');
  await page.getByPlaceholder('Seu nome ou apelido').fill('Ana');
  await page.getByRole('button', { name: 'Começar' }).click();
  await expect(page.getByRole('navigation', { name: 'Navegação' })).toBeVisible();
}

for (const aparelho of ['light', 'dark'] as const) {
  test(`barra do navegador na cor do tema do app, com o aparelho no ${aparelho === 'dark' ? 'escuro' : 'claro'}`, async ({ browser }) => {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: aparelho, baseURL: 'http://127.0.0.1:1420/' });
    const page = await ctx.newPage();
    const p = aparelho === 'dark' ? 'aparelho-escuro' : 'aparelho-claro';
    await abrir(page);
    await confere(page, `${p}-app-claro`);

    const faixas = () => page.evaluate(() => (window as unknown as { __faixas: string[] }).__faixas);
    const antes = (await faixas()).length;
    await page.getByRole('button', { name: 'Usar tema escuro' }).click();
    await confere(page, `${p}-app-escuro`);
    // O Safari novo só relê a cor quando um elemento fixo entra ou sai do topo.
    const novas = (await faixas()).slice(antes);
    expect.soft(novas, 'faixa para o Safari reler a cor').toEqual([await topo(page)]);
    expect.soft(await page.locator('body > [data-sq-barra]').count(), 'a faixa sai logo depois').toBe(0);

    // Tela sem a barra do app (revisão): vale a cor da página.
    await page.goto('#/revisar');
    await confere(page, `${p}-app-escuro-revisar`);

    await page.goto('#/');
    await page.getByRole('button', { name: 'Usar tema claro' }).click();
    await confere(page, `${p}-app-claro-de-novo`);

    // Automático: segue o aparelho, inclusive se ele mudar com o app aberto.
    await page.evaluate(() => localStorage.setItem('sq-theme', 'system'));
    await page.reload();
    await expect(page.getByRole('navigation', { name: 'Navegação' })).toBeVisible();
    await confere(page, `${p}-automatico`);
    await page.emulateMedia({ colorScheme: aparelho === 'dark' ? 'light' : 'dark' });
    await confere(page, `${p}-automatico-mudou`);
    await ctx.close();
  });
}

test('abre já no tema escuro, antes do app carregar (sem piscar branco)', async ({ browser }) => {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: 'light', baseURL: 'http://127.0.0.1:1420/' });
  const page = await ctx.newPage();
  await page.addInitScript(() => localStorage.setItem('sq-theme', 'dark'));
  // Segura o app: o que está na tela é só o que o index.html faz sozinho.
  await page.route('**/src/main.tsx', (r) => r.abort());
  await page.goto('/');
  expect.soft(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  expect.soft(await barra(page)).toBe('rgb(20, 27, 23)');
  await ctx.close();
});
