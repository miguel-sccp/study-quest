import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** "Esqueci minha senha" na tela, com o servidor de login de mentira (nenhum e-mail sai daqui). */
const SHOTS = fileURLToPath(new URL('../test-results/previas-iphone/', import.meta.url));
test.describe.configure({ timeout: 60_000 });
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const USER = { id: 'u1', aud: 'authenticated', email: 'ana@exemplo.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 3600 })}.c2ln`;

test.beforeEach(async ({ page }) => {
  mkdirSync(SHOTS, { recursive: true });
  await page.setViewportSize({ width: 390, height: 844 });
});
async function server(page: Page, answer: (path: string, method: string) => [number, unknown]) {
  const seen: { path: string; method: string; body: Record<string, unknown> }[] = [];
  await page.route('**/auth/v1/**', async (route) => {
    const r = route.request();
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const path = new URL(r.url()).pathname.replace('/auth/v1', '');
    seen.push({ path, method: r.method(), body: (r.postDataJSON() as Record<string, unknown>) ?? {} });
    const [status, body] = answer(path, r.method());
    return route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
  });
  return seen;
}
async function shot(page: Page, name: string) {
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}${name}.jpg`, type: 'jpeg', quality: 60 });
}

test('pede o link pela tela de entrar', async ({ page }) => {
  const seen = await server(page, () => [200, {}]);
  await page.goto('/');
  await page.locator('input').first().fill('Ana');
  await page.getByRole('button', { name: 'Começar' }).click();
  await page.goto('#/turmas');
  await page.getByLabel('E-mail ou nome de usuário').fill('ana@exemplo.com');
  await shot(page, 'senha-1-entrar');
  await page.getByRole('button', { name: 'Esqueci minha senha' }).click();
  await expect(page.getByLabel('E-mail da conta')).toHaveValue('ana@exemplo.com');
  await shot(page, 'senha-2-pedir');
  await page.getByRole('button', { name: 'Mandar o link' }).click();
  await expect(page.getByText('Confira seu e-mail')).toBeVisible();
  await shot(page, 'senha-3-enviado');
  expect(seen).toEqual([{ path: '/recover', method: 'POST', body: expect.objectContaining({ email: 'ana@exemplo.com' }) }]);
  await page.getByRole('button', { name: 'Voltar para entrar' }).click();
  await expect(page.getByRole('button', { name: 'Esqueci minha senha' })).toBeVisible();
});

test('cria a senha nova pelo link do e-mail', async ({ page }) => {
  const seen = await server(page, () => [200, USER]);
  await page.goto(`/?nova-senha=1#access_token=${JWT}&expires_in=3600&refresh_token=r1&token_type=bearer&type=recovery`);
  await expect(page.getByRole('heading', { name: 'Crie sua senha nova' })).toBeVisible();
  expect(page.url()).not.toContain('access_token');
  const save = page.getByRole('button', { name: 'Salvar senha nova' });
  await page.locator('input[type=password]').first().fill('senha-nova');
  await page.locator('input[type=password]').nth(1).fill('senha-errada');
  await expect(page.getByText('As duas senhas estão diferentes.')).toBeVisible();
  await expect(save).toBeDisabled();
  await shot(page, 'senha-4-criar');
  await page.locator('input[type=password]').nth(1).fill('senha-nova');
  await save.click();
  await expect(page.getByRole('heading', { name: 'Senha trocada' })).toBeVisible();
  await expect(page.getByText('ana@exemplo.com')).toBeVisible();
  expect(seen.find((c) => c.method === 'PUT')).toMatchObject({ path: '/user', body: { password: 'senha-nova' } });
  await shot(page, 'senha-5-pronto');
  await page.getByRole('button', { name: 'Continuar no navegador' }).click();
  await expect(page.getByRole('heading', { name: 'Senha trocada' })).toHaveCount(0);
});

test('link vencido: explica e deixa pedir outro', async ({ page }) => {
  await server(page, () => [429, { code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' }]);
  const err = 'error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
  await page.goto(`/?${err}&nova-senha=1#${err}`);
  await expect(page.getByRole('heading', { name: 'Este link não vale mais' })).toBeVisible();
  await page.getByLabel('E-mail da conta').fill('ana@exemplo.com');
  await page.getByRole('button', { name: 'Mandar o link' }).click();
  await expect(page.getByText('Muitos e-mails foram pedidos agora. Tente de novo daqui a uma hora.')).toBeVisible();
  await shot(page, 'senha-6-vencido');
});

// ── As telas em cada idioma, tema e tamanho ─────────────────────────────────
const dict = (lang: string): Record<string, string> =>
  lang === 'pt' ? {} : JSON.parse(readFileSync(fileURLToPath(new URL(`../src/locales/${lang}.json`, import.meta.url)), 'utf8'));

/** O que está torto na tela: texto cortado ou fora da tela, botão que quebra linha ou baixo demais, letra apagada, itens por cima de outros. */
async function problems(page: Page): Promise<string[]> {
  await page.waitForTimeout(400);
  return page.evaluate(() => {
    const out: string[] = [];
    const g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;
    const lum = (colors: string[]) => {
      g.clearRect(0, 0, 1, 1);
      for (const x of colors) { g.fillStyle = x; g.fillRect(0, 0, 1, 1); }
      const [r, gg, b] = Array.from(g.getImageData(0, 0, 1, 1).data).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * r! + 0.7152 * gg! + 0.0722 * b!;
    };
    const bgs = (el: Element | null): string[] => (el ? [...bgs(el.parentElement), getComputedStyle(el).backgroundColor] : ['#fff']);
    if (document.documentElement.scrollWidth > innerWidth) out.push(`a tela rola para o lado (${document.documentElement.scrollWidth} > ${innerWidth})`);
    const root = document.querySelector('main') ?? document.getElementById('root')!;
    const shown = Array.from(root.querySelectorAll<HTMLElement>('*')).filter((e) => e.getClientRects().length && !e.closest('svg'));
    for (const el of shown) {
      const own = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent ?? '').join('').trim();
      if (!own) continue;
      const r = el.getBoundingClientRect();
      const name = `"${own.slice(0, 40)}"`;
      if (r.left < -0.5 || r.right > innerWidth + 0.5) out.push(`${name} sai da tela`);
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') out.push(`${name} não cabe no espaço`);
      if (el.closest('button:disabled')) continue;
      const a = lum(bgs(el));
      const b = lum([...bgs(el), getComputedStyle(el).color]);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (ratio < 4.5) out.push(`${name} com pouco contraste (${ratio.toFixed(2)})`);
    }
    const controls = shown.filter((e) => e.matches('button, input:not([type=checkbox])'));
    for (const [i, el] of controls.entries()) {
      const r = el.getBoundingClientRect();
      const name = `"${(el.innerText || el.getAttribute('autocomplete') || '').slice(0, 40)}"`;
      if (r.height < 32) out.push(`${name} baixo demais para tocar (${r.height}px)`);
      if (el.matches('button') && el.innerText.trim() && r.height > 56) out.push(`${name} quebrou em mais de uma linha (${r.height}px)`);
      for (const other of controls.slice(i + 1)) {
        const o = other.getBoundingClientRect();
        if (r.left < o.right - 1 && o.left < r.right - 1 && r.top < o.bottom - 1 && o.top < r.bottom - 1) out.push(`${name} por cima de "${other.innerText || other.getAttribute('autocomplete')}"`);
      }
    }
    return out;
  });
}

for (const lang of ['pt', 'en', 'es']) for (const theme of ['light', 'dark']) for (const [size, width, height] of [['celular', 360, 740], ['computador', 1280, 800]] as const) {
  test(`telas da senha: ${lang}, ${theme}, ${size}`, async ({ page }) => {
    const d = dict(lang);
    const L = (k: string) => d[k] ?? k;
    await page.setViewportSize({ width, height });
    await page.addInitScript(([l, th]) => { localStorage.setItem('sq-lang', l!); localStorage.setItem('sq-theme', th!); }, [lang, theme]);
    await server(page, (path) => (path === '/recover' ? [200, {}] : [200, USER]));
    const check = async (name: string) => {
      expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(theme);
      expect.soft(await problems(page), name).toEqual([]);
      await shot(page, `senha-${name}-${lang}-${theme}-${size}`);
    };
    const button = (k: string) => page.getByRole('button', { name: L(k), exact: true });

    await page.goto('/');
    await page.locator('input').first().fill('Ana');
    await button('Começar').click();
    await page.goto('#/turmas');
    await expect(button('Esqueci minha senha')).toBeVisible();
    await check('entrar');
    await button('Esqueci minha senha').click();
    await expect(page.getByRole('heading', { name: L('Esqueci minha senha') })).toBeVisible();
    await page.locator('input[type=email]').fill('um.endereco.de.email.bem.comprido.mesmo@escola-exemplo.com.br');
    await check('pedir');
    await button('Mandar o link').click();
    await expect(page.getByRole('heading', { name: L('Confira seu e-mail') })).toBeVisible();
    await check('enviado');

    await page.goto('about:blank');
    await page.goto(`/?nova-senha=1#access_token=${JWT}&expires_in=3600&refresh_token=r1&token_type=bearer&type=recovery`);
    await expect(page.getByRole('heading', { name: L('Crie sua senha nova') })).toBeVisible();
    await page.locator('input[type=password]').first().fill('senha-nova');
    await page.locator('input[type=password]').nth(1).fill('outra');
    await expect(page.getByText(L('As duas senhas estão diferentes.'))).toBeVisible();
    await check('criar');
    await page.locator('input[type=password]').nth(1).fill('senha-nova');
    await button('Salvar senha nova').click();
    await expect(page.getByRole('heading', { name: L('Senha trocada') })).toBeVisible();
    await check('pronto');

    await page.goto('about:blank');
    await page.goto('/?nova-senha=1#error=access_denied&error_code=otp_expired');
    await expect(page.getByRole('heading', { name: L('Este link não vale mais') })).toBeVisible();
    await check('vencido');
  });
}
