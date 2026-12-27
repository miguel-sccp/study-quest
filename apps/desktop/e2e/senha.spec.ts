import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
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
