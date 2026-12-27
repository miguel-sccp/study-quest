import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Site de venda (arquivo local): menu no celular, idiomas, planos e página 404. */
const SITE = new URL('../../site/', import.meta.url).href;
const SHOTS = fileURLToPath(new URL('../test-results/previas-iphone/', import.meta.url));
test.beforeAll(() => { mkdirSync(SHOTS, { recursive: true }); });

for (const width of [360, 390]) test(`celular ${width}px: cabeçalho numa linha`, async ({ page }) => {
  await page.setViewportSize({ width, height: 700 });
  await page.goto(`${SITE}index.html`);
  for (const lang of ['pt', 'en', 'es']) {
    await page.locator('#lang').selectOption(lang);
    expect((await page.locator('nav').first().boundingBox())!.height, lang).toBeLessThan(66);
  }
});

test('celular: o botão ☰ abre o menu completo, em 3 idiomas', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto(`${SITE}index.html`);
  for (const [lang, label] of [['pt', 'Usar no navegador'], ['en', 'Use in browser'], ['es', 'Usar en el navegador']] as const) {
    await page.locator('#lang').selectOption(lang);
    const btn = page.locator('#menu-btn');
    await expect(btn).toBeVisible();
    const box = (await btn.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    // Tudo numa linha só: idioma, Premium e ☰.
    expect((await page.locator('nav').first().boundingBox())!.height).toBeLessThan(66);
    await btn.click();
    await expect(page.locator('#menu-list')).toContainText(label);
    await expect(page.locator('#menu-list a')).toHaveCount(7);
    await page.screenshot({ path: `${SHOTS}site-menu-${lang}.jpg`, type: 'jpeg', quality: 60 });
    await page.keyboard.press('Escape');
    await expect(page.locator('#menu-list')).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    // O app no navegador abre no idioma escolhido aqui.
    expect(await page.evaluate(() => localStorage.getItem('sq-lang'))).toBe(lang);
  }
  await page.locator('#menu-btn').click();
  await page.locator('#menu-list a[href="#planos"]').click();
  await expect(page.locator('#menu-list')).toBeHidden();
});

for (const width of [820, 1280, 1920]) {
  test(`computador (${width}px): todo link do menu está à vista ou no ☰`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const lang of ['pt', 'en', 'es']) {
      await page.goto(`${SITE}index.html`);
      await page.locator('#lang').selectOption(lang);
      const hidden = await page.locator('nav .links a').evaluateAll((els) => els.filter((e) => !(e as HTMLElement).offsetParent).length);
      expect(await page.locator('#menu-btn').isVisible(), `${lang} ${width}`).toBe(hidden > 0);
      expect((await page.locator('nav').first().boundingBox())!.height).toBeLessThan(90);
    }
  });
}

test('planos: desconto certo, preço no formato do idioma e lista sem espaço esticado', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${SITE}index.html`);
  const annual = page.locator('#ba');
  await page.locator('#lang').selectOption('pt');
  await expect(annual).toContainText('37%');
  await annual.click();
  await expect(page.locator('#pa')).toContainText('R$ 12,42');
  await page.locator('#planos').scrollIntoViewIfNeeded();
  const gaps = await page.locator('#lf li').evaluateAll((els) => els.slice(1).map((e, i) => e.getBoundingClientRect().top - els[i]!.getBoundingClientRect().bottom));
  for (const g of gaps) expect(g).toBeLessThan(12);
  await page.screenshot({ path: `${SHOTS}site-planos-pt.jpg`, type: 'jpeg', quality: 60 });
  await page.locator('#lang').selectOption('en');
  await expect(page.locator('#pa')).toContainText('R$12.42');
  await expect(page.locator('footer')).toContainText('Privacy (in Portuguese)');
  await expect(page.locator('#planos')).toContainText(/unlimited AI practice tests/);
});

test('página 404 própria, com o caminho de volta', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto(`${SITE}404.html`);
  await expect(page.getByRole('heading')).toHaveText('Essa página não existe');
  await expect(page.getByRole('link', { name: 'Voltar ao site' })).toHaveAttribute('href', '/');
  await page.screenshot({ path: `${SHOTS}site-404.jpg`, type: 'jpeg', quality: 60 });
});
