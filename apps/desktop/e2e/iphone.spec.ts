import { devices, expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Versão web no iPhone: em cada tela do app, nada pode passar da largura da tela
 * (senão o Safari deixa arrastar a página para os lados), a página não pode rolar
 * para o lado e os campos têm letra de 16px (menor que isso o Safari dá zoom sozinho).
 * Também tira prévias de cada tela em test-results/previas-iphone/ (o CI guarda como artefato).
 */

const SHOTS = fileURLToPath(new URL('../test-results/previas-iphone/', import.meta.url));
const SITE = new URL('../../site/index.html', import.meta.url).href;
const FX = fileURLToPath(new URL('../../../packages/ingest/test/fixtures/', import.meta.url));

const PHONES = [
  { name: 'iPhone SE', device: devices['iPhone SE (3rd gen)'] }, // 375 px
  { name: 'iPhone 13', device: devices['iPhone 13'] }, // 390 px
  { name: 'iPhone 15 Pro', device: devices['iPhone 15 Pro'] }, // 393 px
  { name: 'iPhone 16 Pro Max', device: devices['iPhone 16 Pro Max'] }, // 440 px
];

const ROUTES: [string, string][] = [
  ['/', 'inicio'],
  ['/biblioteca', 'biblioteca'],
  ['/turmas', 'turmas'],
  ['/social', 'social'],
  ['/perfil', 'perfil'],
  ['/estudar', 'estudar-um-tema'],
  ['/importar', 'importar'],
  ['/provas', 'provas'],
  ['/enem', 'simulado-enem'],
  ['/redacao', 'redacao'],
  ['/conquistas', 'conquistas'],
  ['/ranking', 'ranking'],
  ['/amigos', 'amigos'],
  ['/relatorio', 'relatorio'],
  ['/premium', 'premium'],
  ['/configuracoes', 'configuracoes'],
];

/** O que passa da largura da tela (fora de quadros que rolam sozinhos, como tabelas e código). */
async function overflow(page: Page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const scrollsX = (el: Element) => /(auto|scroll)/.test(getComputedStyle(el).overflowX);
    const insideScroller = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (scrollsX(p)) return true;
      return false;
    };
    const wide: string[] = [];
    for (const el of Array.from(document.querySelectorAll('#root *'))) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(el).position === 'fixed') continue;
      if ((r.right > vw + 1 || r.left < -1) && !insideScroller(el)) {
        const cls = typeof el.className === 'string' ? el.className.slice(0, 80) : '';
        wide.push(`<${el.tagName.toLowerCase()} class="${cls}"> ${Math.round(r.left)}..${Math.round(r.right)}px "${(el.textContent ?? '').trim().slice(0, 40)}"`);
        if (wide.length >= 5) break;
      }
    }
    window.scrollTo(200, 0);
    const root = document.getElementById('root')!;
    root.scrollLeft = 200;
    const main = document.querySelector('main');
    if (main) main.scrollLeft = 200;
    const moved = window.scrollX + root.scrollLeft + (main?.scrollLeft ?? 0);
    const smallInputs = Array.from(document.querySelectorAll('input, textarea, select'))
      .filter((el) => (el as HTMLElement).offsetParent && parseFloat(getComputedStyle(el).fontSize) < 16)
      .map((el) => `${el.tagName.toLowerCase()}[${(el as HTMLInputElement).placeholder || (el as HTMLInputElement).name || (el as HTMLInputElement).type}] ${getComputedStyle(el).fontSize}`);
    return { vw, wide, moved, smallInputs };
  });
}

for (const phone of PHONES) {
  test(`app web no ${phone.name}: tela reta, sem nada vazando e sem zoom nos campos`, async ({ browser }) => {
    const ctx = await browser.newContext({ ...phone.device, baseURL: 'http://127.0.0.1:1420/' });
    const page = await ctx.newPage();
    const slug = phone.name.toLowerCase().replace(/\s+/g, '-');
    mkdirSync(SHOTS, { recursive: true });

    await page.goto('/');
    const name = page.getByPlaceholder('Seu nome ou apelido');
    await expect(name).toBeVisible();
    const first = await overflow(page);
    expect.soft(first.smallInputs, 'campos com letra menor que 16px (o iPhone dá zoom)').toEqual([]);
    await page.screenshot({ path: `${SHOTS}${slug}-00-boas-vindas.png` });
    await name.fill('Ana');
    await page.getByRole('button', { name: 'Começar' }).click();
    await expect(page.getByRole('navigation', { name: 'Navegação' })).toBeVisible();

    let n = 1;
    for (const [route, label] of ROUTES) {
      await page.goto(`#${route}`);
      await page.waitForTimeout(600);
      const o = await overflow(page);
      expect.soft(o.wide, `${route}: passa da largura de ${o.vw}px`).toEqual([]);
      expect.soft(o.moved, `${route}: a tela foi para o lado`).toBe(0);
      expect.soft(o.smallInputs, `${route}: campos com letra menor que 16px (o iPhone dá zoom)`).toEqual([]);
      await page.screenshot({ path: `${SHOTS}${slug}-${String(n++).padStart(2, '0')}-${label}.png` });
    }

    // Tema escuro, para conferir contraste.
    await page.goto('#/');
    await page.getByRole('button', { name: 'Usar tema escuro' }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}${slug}-99-inicio-escuro.png` });
    await ctx.close();
  });
}

test('site (página de baixar) no iPhone: nada vazando para o lado', async ({ browser }) => {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  mkdirSync(SHOTS, { recursive: true });
  await page.goto(SITE);
  await page.waitForTimeout(500);
  const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, vw: window.innerWidth }));
  expect.soft(w.doc, 'o site passa da largura da tela').toBeLessThanOrEqual(w.vw);
  await page.screenshot({ path: `${SHOTS}site-iphone-13.png`, fullPage: true });
  await ctx.close();
});

test('cartão de Fórmula no iPhone: comando como código, fórmula cabe na tela, legenda sem sobrepor', async ({ browser }) => {
  const ctx = await browser.newContext({ ...devices['iPhone SE (3rd gen)'], baseURL: 'http://127.0.0.1:1420/' });
  const page = await ctx.newPage();
  mkdirSync(SHOTS, { recursive: true });
  await page.goto('/');
  await page.getByPlaceholder('Seu nome ou apelido').fill('Ana');
  await page.getByRole('button', { name: 'Começar' }).click();
  await page.goto('#/importar');
  await page.getByPlaceholder('Ex.: Biologia').fill('Programação');
  await page.setInputFiles('[data-testid=file-input]', FX + 'apostila.pdf');
  await page.getByRole('button', { name: 'Criar trilha' }).click({ timeout: 120_000 });
  await page.waitForURL(/plano/);
  const trackId = page.url().match(/trilha\/([^/]+)\/plano/)![1];
  // Uma lição com as duas fórmulas que davam problema no iPhone.
  const lessonId = await page.evaluate(async (id) => {
    type Repo = { getTrackTree(id: string): Promise<{ lessons: { id: string; kind: string }[] }>; getLesson(id: string): Promise<Record<string, unknown>>; updateLessonContent(l: unknown): Promise<void> };
    const repo = (window as unknown as { __sq: { repo: Repo } }).__sq.repo;
    const tree = await repo.getTrackTree(id);
    const l = await repo.getLesson(tree.lessons.find((x) => x.kind === 'lesson')!.id);
    await repo.updateLessonContent({ ...l, status: 'ready', sections: [
      { kind: 'formula', title: 'Comando de compilação', body: 'Use este comando para compilar.', formula: 'javac NomeDoArquivo.java',
        variables: [{ symbol: 'javac', meaning: 'executável do compilador Java' }, { symbol: 'NomeDoArquivo', meaning: 'nome do arquivo fonte sem espaços, com extensão .java' }] },
      { kind: 'formula', title: 'Fórmula de Bhaskara', body: 'Raízes da equação do 2º grau.', formula: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a} \\quad \\text{com} \\quad \\Delta = b^2 - 4ac \\geq 0',
        variables: [{ symbol: '\\Delta', meaning: 'discriminante' }, { symbol: 'coeficiente', meaning: 'número que multiplica a variável' }] },
    ] });
    return l.id as string;
  }, trackId);
  await page.waitForTimeout(300);
  await page.goto(`#/licao/${lessonId}`);
  await page.getByRole('button', { name: 'Ver lição inteira' }).click();
  const cards = page.getByTestId('formula-card');
  await expect(cards).toHaveCount(2);
  // O comando aparece como código (letra de máquina), inteiro, e não como conta.
  await expect(cards.nth(0).locator('pre code')).toHaveText('javac NomeDoArquivo.java');
  await expect(cards.nth(0).locator('.katex')).toHaveCount(0);
  const problems = await page.evaluate(() => {
    const out: string[] = [];
    document.querySelectorAll('[data-testid=formula-card]').forEach((card, n) => {
      const c = card.getBoundingClientRect();
      card.querySelectorAll('pre, .katex-display, li button > *').forEach((el) => {
        const r = el.getBoundingClientRect();
        // Fórmula longa demais mesmo na letra mínima: pode passar, mas só rolando dentro do cartão e com o começo visível.
        const scrollBox = el.classList.contains('katex-display') ? el.closest('[data-formula-box]') : null;
        if (scrollBox && r.left >= c.left - 1 && getComputedStyle(scrollBox).overflowX === 'auto') return;
        if (r.width && (r.left < c.left - 1 || r.right > c.right + 1)) {
          const p = el.parentElement!.getBoundingClientRect();
          out.push(`cartão ${n + 1}: ${el.tagName}.${String((el as HTMLElement).className).slice(0, 60)} "${(el.textContent ?? '').slice(0, 30)}" vai de ${Math.round(r.left)} a ${Math.round(r.right)} (pai ${Math.round(p.left)}..${Math.round(p.right)}, cartão ${Math.round(c.left)}..${Math.round(c.right)})`);
        }
      });
      const pre = card.querySelector('pre');
      if (pre && pre.scrollWidth > pre.clientWidth + 1) out.push(`cartão ${n + 1}: o comando passa da largura`);
      card.querySelectorAll('li button').forEach((b, k) => {
        const [sym, text] = Array.from(b.children).map((x) => x.getBoundingClientRect());
        const overlap = sym && text && sym.right > text.left + 1 && sym.bottom > text.top + 1 && text.bottom > sym.top + 1;
        if (overlap) out.push(`cartão ${n + 1}, legenda ${k + 1}: símbolo em cima do texto`);
      });
    });
    return out;
  });
  expect(problems).toEqual([]);
  await page.screenshot({ path: `${SHOTS}formula-iphone-se.png`, fullPage: false });
  await cards.nth(1).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}formula-iphone-se-bhaskara.png` });
  await ctx.close();
});

/**
 * Texto espremido: frase longa numa coluna estreita (várias linhas de 1 ou 2 palavras), que aparece
 * quando um botão ou selo ao lado toma a largura. Confere as telas no celular e no notebook,
 * nos três idiomas (as traduções em inglês e espanhol costumam ser mais longas).
 */
async function squeezed(page: Page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll('#root *'))) {
      const own = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent ?? '').join('').trim();
      if (own.length < 25) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const cs = getComputedStyle(el);
      const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.35;
      const lines = Math.round(r.height / lh);
      if (lines >= 3 && r.width < Math.min(150, vw * 0.4)) {
        const chain: string[] = [];
        for (let p: Element | null = el; p && chain.length < 3; p = p.parentElement) chain.push(`${p.tagName.toLowerCase()}.${(typeof p.className === 'string' ? p.className : '').split(' ').slice(0, 4).join('.')}`);
        out.push(`${Math.round(r.width)}px ${lines} linhas "${own.slice(0, 50)}" ← ${chain.join(' < ')}`);
      }
    }
    return out;
  });
}

const TEXT_ROUTES = ['/', '/perfil', '/configuracoes', '/premium', '/turmas', '/social', '/estudar', '/redacao', '/enem', '/provas'];
for (const lang of ['pt', 'en', 'es'] as const) {
  for (const size of [{ name: 'iPhone SE', device: devices['iPhone SE (3rd gen)'] }, { name: 'notebook', device: { viewport: { width: 1280, height: 800 } } }]) {
    test(`texto sem espremer (${lang}, ${size.name})`, async ({ browser }) => {
      const ctx = await browser.newContext({ ...size.device, baseURL: 'http://127.0.0.1:1420/' });
      await ctx.addInitScript((l) => localStorage.setItem('sq-lang', l), lang);
      const page = await ctx.newPage();
      await page.goto('/');
      await page.locator('input').first().fill('Ana');
      await page.getByRole('button', { name: { pt: 'Começar', en: 'Start', es: 'Empezar' }[lang], exact: true }).click();
      await page.waitForTimeout(500);
      const all: string[] = [];
      for (const route of TEXT_ROUTES) {
        await page.goto(`#${route}`);
        await page.waitForTimeout(600);
        for (const s of await squeezed(page)) all.push(`${route}: ${s}`);
      }
      if (all.length) console.log(`[texto espremido ${lang} ${size.name}]\n` + all.join('\n'));
      expect.soft(all, 'texto espremido numa coluna estreita').toEqual([]);
      await ctx.close();
    });
  }
}
