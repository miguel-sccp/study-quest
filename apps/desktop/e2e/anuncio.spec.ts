import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Anúncio do próprio Premium: na 3ª lição concluída, marcado como anúncio, fecha na hora, e nunca para criança. As fotos vão no artefato do CI. */
const SHOTS = fileURLToPath(new URL('../test-results/previas-iphone/', import.meta.url));

async function start(page: Page, grade: string | null, mode = 'light', lang = 'pt') {
  mkdirSync(SHOTS, { recursive: true });
  await page.goto('/');
  await page.locator('input').first().fill('Ana');
  await page.getByRole('button', { name: /^Começar$/ }).click();
  await expect(page.locator('aside')).toBeAttached();
  await page.evaluate(async ({ grade, mode, lang }) => {
    if (grade) localStorage.setItem('sq-e2e-serie', grade);
    localStorage.setItem('sq-theme', mode);
    localStorage.setItem('sq-lang', lang);
    type Repo = { createSubject(n: string, c: string): Promise<{ id: string }>; saveTrackTree(t: unknown): Promise<void> };
    const { repo, flush } = (window as unknown as { __sq: { repo: Repo; flush?: () => Promise<void> } }).__sq;
    const sub = await repo.createSubject('Física', '#4ade80');
    await repo.saveTrackTree({
      track: { id: 'trk', subjectId: sub.id, materialId: null, title: 'Física: movimento', description: '', status: 'active', origin: 'ai', createdAt: new Date().toISOString() },
      units: [{ id: 'unt', trackId: 'trk', ord: 1, title: 'Começo', summary: '', difficulty: 2, importance: 3, estMinutes: 20, prerequisiteIds: [], sourceRefs: [] }],
      concepts: [], questions: [],
      lessons: [1, 2, 3, 4].map((n) => ({ id: `les-${n}`, unitId: 'unt', ord: n, kind: 'lesson', title: `Lição ${n}`, conceptIds: [], estMinutes: 8, status: 'ready', origin: 'ai', sections: [{ kind: 'intro', title: 'Velocidade média', body: 'A velocidade média olha a distância total e o tempo total.' }] })),
    });
    await flush?.();
  }, { grade, mode, lang });
  await page.reload();
}

const finish = async (page: Page, n: number, done = 'Concluir leitura', title = 'Etapa concluída!') => {
  await page.goto(`#/licao/les-${n}`);
  await page.getByRole('button', { name: done }).click();
  await expect(page.getByText(title)).toBeVisible();
};
const next = (page: Page, name = 'Continuar') => page.getByRole('button', { name, exact: true }).click();
const ad = (page: Page) => page.locator('[data-anuncio]');

for (const [name, viewport, mode] of [
  ['pc-claro', { width: 1360, height: 860 }, 'light'], ['pc-escuro', { width: 1360, height: 860 }, 'dark'],
  ['celular-claro', { width: 390, height: 844 }, 'light'], ['celular-escuro', { width: 390, height: 844 }, 'dark'],
] as const) {
  test(`anúncio do Premium na 3ª lição: ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await start(page, '2', mode);
    await finish(page, 1);
    await expect(page.getByText(/^Aviso: na conta grátis/)).toBeVisible();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${SHOTS}anuncio-${name}-1-aviso.jpg`, type: 'jpeg', quality: 80 });
    await next(page);
    await expect(page).toHaveURL(/trilha/);
    await finish(page, 2);
    await expect(page.getByText(/^Aviso: na conta grátis/)).toHaveCount(0);
    await next(page);
    await expect(page).toHaveURL(/trilha/);
    await finish(page, 3);
    await next(page);
    await expect(ad(page)).toBeVisible();
    await expect(ad(page).getByText('Anúncio', { exact: true })).toBeVisible();
    // Nada toca sozinho.
    expect(await page.locator('video').evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
    await page.waitForTimeout(900);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'sobra para o lado').toBeLessThanOrEqual(0);
    // Os dois botões cabem na tela sem rolar.
    for (const b of [ad(page).getByRole('button', { name: 'Continuar' }), ad(page).getByRole('link', { name: 'Ver o Premium' })]) await expect(b).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `${SHOTS}anuncio-${name}-2-anuncio.jpg`, type: 'jpeg', quality: 80 });
    await ad(page).getByRole('button', { name: 'Fechar' }).click();
    await expect(page).toHaveURL(/trilha/);
    // A 4ª não mostra de novo.
    await finish(page, 4);
    await next(page);
    await expect(page).toHaveURL(/trilha/);
    await expect(ad(page)).toHaveCount(0);
  });
}

for (const grade of ['f6', null]) {
  test(`${grade ? 'criança' : 'quem não disse a série'} não vê`, async ({ page }) => {
    await start(page, grade);
    for (const n of [1, 2, 3]) {
      await finish(page, n);
      await expect(page.getByText(/^Aviso: na conta grátis/)).toHaveCount(0);
      await next(page);
      await expect(page).toHaveURL(/trilha/);
    }
    expect(await page.evaluate(() => localStorage.getItem('sq-anuncio'))).toBeNull();
  });
}

test('em inglês não toca o vídeo em português: quem fala é o Otto do app', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page, '2', 'light', 'en');
  for (const n of [1, 2, 3]) {
    await finish(page, n, 'Finish reading', 'Step complete!');
    await next(page, 'Continue');
    if (n < 3) await expect(page).toHaveURL(/trilha/);
  }
  await expect(ad(page).getByText('Lesson done. Now, an ad of mine.')).toBeVisible();
  await expect(page.locator('video')).toHaveCount(0);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${SHOTS}anuncio-ingles.jpg`, type: 'jpeg', quality: 80 });
});

test('se o vídeo não abre, o Otto do app fala no lugar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/anuncio/premium.mp4', (r) => r.abort());
  await start(page, '2');
  for (const n of [1, 2]) { await finish(page, n); await next(page); await expect(page).toHaveURL(/trilha/); }
  await finish(page, 3);
  await next(page);
  await ad(page).getByRole('button', { name: /Ver o vídeo/ }).click();
  await expect(ad(page).getByText('Lição feita. Agora, um anúncio meu.')).toBeVisible();
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${SHOTS}anuncio-sem-video.jpg`, type: 'jpeg', quality: 80 });
  await ad(page).getByRole('link', { name: 'Ver o Premium' }).click();
  await expect(page).toHaveURL(/premium/);
});
