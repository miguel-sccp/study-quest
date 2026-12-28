import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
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
  // Os 3 principais e, no "Ver tudo", o resto: cada lista sem espaço esticado.
  await page.locator('#lf summary').click();
  for (const list of ['#lf ul.main > li', '#lf details ul > li']) {
    const gaps = await page.locator(list).evaluateAll((els) => els.slice(1).map((e, i) => e.getBoundingClientRect().top - els[i]!.getBoundingClientRect().bottom));
    expect(gaps.length, list).toBeGreaterThan(0);
    for (const g of gaps) expect(g, list).toBeLessThan(12);
  }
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

// ---- Baixar pelo site: a telinha de confirmar e o arquivo vindo de .../baixar/ ----

const TIPO: Record<string, string> = { html: 'text/html', js: 'text/javascript', svg: 'image/svg+xml', css: 'text/css' };
const VERSOES = {
  win: { versao: '0.2.15', bytes: 11359148, arquivo: 'StudyQuest-Windows.exe' },
  apk: { versao: '0.2.15', bytes: 31419192, arquivo: 'StudyQuest.apk' },
  linux: { versao: '0.2.15', bytes: 91228664, arquivo: 'StudyQuest-Linux.AppImage' },
  mac: { versao: '0.2.14', bytes: 24209651, arquivo: 'StudyQuest-Mac.dmg' },
};
/** O site como no ar, num endereço de mentira. Devolve os endereços pedidos fora da fonte do Google. */
async function siteNoAr(page: Page, comLista = true) {
  const pedidos: string[] = [];
  page.on('request', (r) => { if (!/fonts\.g/.test(r.url())) pedidos.push(r.url()); });
  await page.route('https://site.teste/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/baixar/versoes.json') return comLista ? route.fulfill({ json: VERSOES }) : route.fulfill({ status: 404, body: '' });
    if (path.startsWith('/baixar/')) return route.fulfill({ body: 'instalador', contentType: 'application/octet-stream', headers: { 'content-disposition': 'attachment' } });
    if (path === '/icon.svg') return route.fulfill({ status: 404, body: '' });
    const file = path.endsWith('/') ? `${path}index.html` : path;
    return route.fulfill({ body: readFileSync(fileURLToPath(new URL(`.${file}`, SITE)), 'utf8'), contentType: TIPO[file.split('.').pop()!] ?? 'text/plain' });
  });
  return pedidos;
}

for (const [aparelho, width, height] of [['computador', 1280, 800], ['celular', 360, 740]] as const) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`baixar no ${aparelho}, tema ${colorScheme}: telinha nos 3 idiomas`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width, height });
      await siteNoAr(page);
      await page.goto('https://site.teste/');
      for (const [lang, titulo, versao, sim, nao] of [
        ['pt', 'Baixar o Study Quest para Android?', 'versão 0.2.15 · 30 MB', 'Baixar', 'Agora não'],
        ['en', 'Download Study Quest for Android?', 'version 0.2.15 · 30 MB', 'Download', 'Not now'],
        ['es', '¿Descargar Study Quest para Android?', 'versión 0.2.15 · 30 MB', 'Descargar', 'Ahora no'],
      ] as const) {
        await page.locator('#lang').selectOption(lang);
        await expect(page.locator('#dl-apk-t')).toContainText(versao);
        await page.locator('#dl-apk').click();
        const caixa = page.getByRole('dialog', { name: titulo });
        await expect(caixa).toBeVisible();
        await expect(caixa).toContainText(versao);
        await expect(caixa.getByRole('link', { name: sim })).toBeFocused();
        const box = (await caixa.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        for (const b of await caixa.locator('.b > *').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await page.waitForTimeout(250);
        await page.screenshot({ path: `${SHOTS}site-baixar-${aparelho}-${colorScheme}-${lang}.png` });
        await caixa.getByRole('button', { name: nao }).click();
        await expect(caixa).toBeHidden();
      }
    });
  }
}

test('baixar: cada sistema vem do próprio site, e nada passa pelo GitHub', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const pedidos = await siteNoAr(page);
  await page.goto('https://site.teste/');
  for (const [id, nome, arquivo, v] of [
    ['dl-win', 'Windows', 'StudyQuest-Windows.exe', '0.2.15'],
    ['dl-apk', 'Android', 'StudyQuest.apk', '0.2.15'],
    ['dl-linux', 'Linux', 'StudyQuest-Linux.AppImage', '0.2.15'],
    ['dl-mac', 'Mac', 'StudyQuest-Mac.dmg', '0.2.14'],
  ] as const) {
    await expect(page.locator(`#${id}-t`)).toContainText(v);
    await page.locator(`#${id}`).click();
    const caixa = page.getByRole('dialog', { name: `Baixar o Study Quest para ${nome}?` });
    const baixou = page.waitForEvent('download');
    await caixa.getByRole('link', { name: 'Baixar' }).click();
    const d = await baixou;
    expect(d.url()).toBe(`https://site.teste/baixar/${arquivo}?v=${v}`);
    expect(d.suggestedFilename()).toBe(arquivo);
    await expect(caixa).toBeHidden();
  }
  // Fechar sem baixar: Esc e toque fora.
  let extra = 0;
  page.on('download', () => { extra++; });
  await page.locator('#dl-win').click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.locator('#dl-win').click();
  await page.mouse.click(5, 400);
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(extra).toBe(0);
  expect(pedidos.filter((u) => !u.startsWith('https://site.teste/'))).toEqual([]);
});

test('baixar: sem a lista de versões a telinha funciona igual', async ({ page }) => {
  await siteNoAr(page, false);
  await page.goto('https://site.teste/');
  await page.locator('#dl-linux').click();
  const caixa = page.getByRole('dialog', { name: 'Baixar o Study Quest para Linux?' });
  await expect(caixa.locator('.d')).toHaveText('Arquivo .AppImage');
  const baixou = page.waitForEvent('download');
  await caixa.getByRole('link', { name: 'Baixar' }).click();
  expect((await baixou).url()).toBe('https://site.teste/baixar/StudyQuest-Linux.AppImage');
});

test('página de links da bio: o botão do Android abre a mesma telinha', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const pedidos = await siteNoAr(page);
  await page.goto('https://site.teste/links/');
  await expect(page.locator('#l-android-t')).toHaveText('Arquivo .apk · versão 0.2.15 · 30 MB');
  await page.locator('#l-android').click();
  const caixa = page.getByRole('dialog', { name: 'Baixar o Study Quest para Android?' });
  await expect(caixa).toBeVisible();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${SHOTS}site-baixar-links.png` });
  const baixou = page.waitForEvent('download');
  await caixa.getByRole('link', { name: 'Baixar' }).click();
  expect((await baixou).url()).toBe('https://site.teste/baixar/StudyQuest.apk?v=0.2.15');
  expect(pedidos.filter((u) => !u.startsWith('https://site.teste/'))).toEqual([]);
});

for (const [aparelho, width, colorScheme] of [['celular', 390, 'light'], ['celular-escuro', 390, 'dark'], ['pc', 1280, 'light']] as const)
  test(`quem somos (${aparelho}): texto do Miguel, um gato só e nada passa da tela, em 3 idiomas`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`${SITE}index.html`);
    for (const [lang, line] of [['pt', 'Oi, eu sou o Miguel.'], ['en', "Hi, I'm Miguel."], ['es', 'Hola, soy Miguel.']] as const) {
      await page.locator('#lang').selectOption(lang);
      const about = page.locator('#sobre');
      await expect(about).toContainText(line);
      await expect(about.locator('.gato svg')).toHaveCount(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), lang).toBe(true);
      await about.scrollIntoViewIfNeeded();
      await page.waitForTimeout(700);
      await about.screenshot({ path: `${SHOTS}site-sobre-${aparelho}-${lang}.png` });
    }
    // A comparação fica fechada, e abre inteira.
    await page.locator('#lang').selectOption('pt');
    await expect(page.locator('.cmp')).toBeHidden();
    await page.locator('.comparar summary').click();
    await expect(page.locator('.cmp tbody tr')).toHaveCount(6);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
