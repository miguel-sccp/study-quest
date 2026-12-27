import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

/**
 * Tela de descanso: parado por um tempo, aparece a logo com o gatinho dormindo em cima; tecla ou clique volta
 * para a mesma tela. Não abre na revisão (nem em lição, exercício, simulado, ENEM e redação).
 * Nos testes o tempo é curto (localStorage 'sq-descanso-ms'); no app é 1 minuto.
 */
const SHOTS = fileURLToPath(new URL('../test-results/previas-descanso/', import.meta.url));

test('tela de descanso abre parado e fecha ao tocar ou apertar tecla', async ({ page }) => {
  await page.goto('/');
  await page.getByPlaceholder('Seu nome ou apelido').fill('Ana');
  await page.getByRole('button', { name: 'Começar' }).click();
  // Espera a tela de início e a gravação do perfil (~50 ms depois) antes de recarregar.
  await expect(page.locator('aside')).toBeVisible();
  await page.waitForTimeout(300);
  await page.evaluate(() => localStorage.setItem('sq-descanso-ms', '1500'));
  await page.goto('#/biblioteca');
  await page.reload();

  const rest = page.getByTestId('tela-descanso');
  await expect(rest).toBeVisible({ timeout: 10_000 });
  await expect(rest.getByRole('img', { name: 'Gatinho dormindo em cima da logo do Study Quest' })).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}computador-escuro.png` });
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
  await page.screenshot({ path: `${SHOTS}computador-claro.png` });
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));

  // Tecla: volta para a mesma tela.
  await page.keyboard.press('Enter');
  await expect(rest).toBeHidden();
  await expect(page).toHaveURL(/#\/biblioteca$/);

  // Parado de novo: abre de novo; clique fecha sem apertar nada embaixo.
  await expect(rest).toBeVisible({ timeout: 10_000 });
  await rest.click();
  await expect(rest).toBeHidden();
  await expect(page).toHaveURL(/#\/biblioteca$/);

  // Na revisão não abre.
  await page.goto('#/revisar');
  await page.waitForTimeout(4000);
  await expect(rest).toBeHidden();
});
