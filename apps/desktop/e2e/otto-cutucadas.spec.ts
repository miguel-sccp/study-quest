import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Cutucar o Otto: gesto e fala se alternam, no fim ele some, vigia e volta. */
const SHOTS = fileURLToPath(new URL('../test-results/previas-iphone/', import.meta.url));

const poke = async (page: Page, x = 0.6, y = 0.55) => {
  const b = (await page.locator('.sq-peek-btn').first().boundingBox())!;
  await page.mouse.click(b.x + b.width * x, b.y + b.height * y);
};

for (const [name, viewport] of [['pc', { width: 1360, height: 860 }], ['celular', { width: 390, height: 844 }]] as const) {
  test(`cutucar o Otto: ${name}`, async ({ page }) => {
    mkdirSync(SHOTS, { recursive: true });
    await page.setViewportSize(viewport);
    await page.goto('/');
    const scene = page.locator('.sq-cena').first();
    const bubble = scene.locator('.sq-balao');
    await expect(bubble).toHaveText('Estudar comigo é inevitável. Melhor aproveitar.');
    await page.waitForTimeout(2500); // a abertura sai da frente
    const seen: string[] = [];
    for (let i = 1; i <= 7; i++) {
      await poke(page);
      await expect(scene).toHaveAttribute('data-cutucada', /.+/);
      const move = (await scene.getAttribute('data-cutucada'))!;
      seen.push(move);
      if (move === 'tapa') {
        await expect(scene.locator('[data-tapa]')).toHaveCount(1);
        await page.waitForTimeout(250);
      }
      await page.screenshot({ path: `${SHOTS}otto-${name}-${i}-${move}.jpg`, type: 'jpeg', quality: 70 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'a página não rola para o lado').toBeLessThanOrEqual(0);
      if (i % 2) await expect(bubble).toHaveCount(0);
      else await expect(bubble).toHaveText(/clica|cutuc|dormindo|botão|barriga|estudar/i);
      if (i < 7) await page.waitForTimeout(500);
    }
    expect(seen[1]).toBe('leve');
    expect(seen.slice(3, 4)).toEqual(['bravo']);
    expect(seen.slice(5)).toEqual(['aviso', 'esconde']);
    await expect(scene).toHaveAttribute('data-cutucada', 'vigia', { timeout: 4000 });
    await expect(scene).toHaveAttribute('data-cutucada', 'susto', { timeout: 4000 });
    await expect(bubble).toHaveText('Eu avisei.');
    await page.screenshot({ path: `${SHOTS}otto-${name}-8-susto.jpg`, type: 'jpeg', quality: 70 });
    // Depois ele se acalma e volta com uma fala geral.
    await expect(bubble).toHaveText('Estudar comigo é inevitável. Melhor aproveitar.', { timeout: 8000 });
    await expect(scene).not.toHaveAttribute('data-cutucada', /.+/);
  });
}

test('cutucar o Otto com "reduzir movimento": sempre fala, some e volta sem susto', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const scene = page.locator('.sq-cena').first();
  await expect(scene).toBeVisible();
  await page.waitForTimeout(2500);
  for (const move of ['leve', 'bravo', 'aviso', 'esconde']) {
    await poke(page);
    await expect(scene).toHaveAttribute('data-cutucada', move);
    await page.waitForTimeout(450);
  }
  await expect(scene).toHaveAttribute('data-cutucada', 'volta', { timeout: 5000 });
});
