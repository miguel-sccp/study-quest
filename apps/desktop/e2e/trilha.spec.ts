import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** A trilha em caminho: o Otto espera na etapa da vez e anda até a próxima na volta da lição. As fotos vão no artefato do CI. */
const SHOTS = fileURLToPath(new URL('../test-results/previas-iphone/', import.meta.url));
test.describe.configure({ timeout: 120_000 });

const UNITS = [
  { id: 'vel', title: 'Velocidade', lessons: ['Velocidade média', 'Gráficos do movimento', 'Aceleração'] },
  { id: 'for', title: 'Forças', lessons: ['O que é força', 'Primeira lei de Newton e o que acontece quando nenhuma força age', 'Atrito', 'Força, massa e aceleração'] },
];

async function open(page: Page, mode: string) {
  mkdirSync(SHOTS, { recursive: true });
  await page.goto('/');
  await page.evaluate((x) => { document.documentElement.setAttribute('data-theme', x); localStorage.setItem('sq-theme', x); }, mode);
  await page.locator('input').first().fill('Ana');
  await page.getByRole('button', { name: /^Começar$/ }).click();
  await expect(page.locator('aside')).toBeAttached();
  await page.evaluate(async (units) => {
    type Repo = { createSubject(n: string, c: string): Promise<{ id: string }>; saveTrackTree(t: unknown): Promise<void> };
    const { repo, flush } = (window as unknown as { __sq: { repo: Repo; flush?: () => Promise<void> } }).__sq;
    const sub = await repo.createSubject('Física', '#4ade80');
    await repo.saveTrackTree({
      track: { id: 'trk', subjectId: sub.id, materialId: null, title: 'Física: movimento', description: '', status: 'active', origin: 'ai', createdAt: new Date().toISOString() },
      units: units.map((u, i) => ({ id: u.id, trackId: 'trk', ord: i + 1, title: u.title, summary: '', difficulty: 2, importance: 3, estMinutes: 20, prerequisiteIds: [], sourceRefs: [] })),
      concepts: [],
      lessons: units.flatMap((u) => [...u.lessons, 'Desafio da unidade'].map((title, i) => ({ id: `${u.id}-${i}`, unitId: u.id, ord: i + 1, kind: i === u.lessons.length ? 'boss' : 'lesson', title, conceptIds: [], estMinutes: 8, status: i ? 'needs_content' : 'ready', origin: 'ai', sections: [] }))),
      questions: [],
    });
    await flush?.();
  }, UNITS);
}

/** Termina etapas por baixo dos panos e volta para a trilha, como quem sai de uma lição. */
async function finish(page: Page, scores: [string, number][]) {
  await page.goto('#/biblioteca');
  await page.evaluate(async (all) => {
    type Lesson = { id: string };
    const { study } = (window as unknown as { __sq: { study: { trackView(id: string): Promise<{ tree: { lessons: Lesson[] } }>; completeLesson(l: Lesson, s: number): Promise<unknown> } } }).__sq;
    const { tree } = await study.trackView('trk');
    for (const [id, score] of all) await study.completeLesson(tree.lessons.find((l) => l.id === id)!, score);
  }, scores);
  await page.waitForTimeout(5_200); // o app só relê a trilha depois de 5 s (na lição de verdade ele relê na hora)
  await page.goto('#/trilha/trk');
}

const step = (page: Page, title: string) => page.locator('.sq-passo', { hasText: title }).first();
/** O Otto está parado em cima da bolinha desta etapa. */
async function sitsOn(page: Page, title: string) {
  await expect(page.locator('.sq-otto')).toHaveAttribute('data-anda', 'false', { timeout: 15_000 });
  await expect(async () => {
    const cat = (await page.locator('.sq-otto > button').boundingBox())!;
    const dot = (await step(page, title).locator('.sq-bola').boundingBox())!;
    expect(Math.abs(cat.x + cat.width / 2 - (dot.x + dot.width / 2))).toBeLessThan(4);
    expect(Math.abs(cat.y + cat.height - dot.y)).toBeLessThan(16);
  }).toPass({ timeout: 15_000 });
}

for (const [name, viewport, mode] of [
  ['pc-claro', { width: 1360, height: 860 }, 'light'], ['pc-escuro', { width: 1360, height: 860 }, 'dark'],
  ['celular-claro', { width: 390, height: 844 }, 'light'], ['celular-escuro', { width: 390, height: 844 }, 'dark'],
] as const) {
  test(`trilha em caminho: ${name}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.setViewportSize(viewport);
    await open(page, mode);
    const shot = async (id: string) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `sobra para o lado em ${id}`).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `${SHOTS}trilha-${name}-${id}.jpg`, type: 'jpeg', quality: 70 });
    };

    // Começo: o Otto na primeira, o resto fechado, e o motivo aparece no toque.
    await page.goto('#/trilha/trk');
    await sitsOn(page, 'Velocidade média');
    await expect(page.locator('.sq-passo[data-situacao=locked]')).toHaveCount(8);
    await page.waitForTimeout(600);
    await shot('1-comeco');
    await step(page, 'Gráficos do movimento').getByRole('button').click();
    await expect(page.getByText('Conclua a etapa anterior com pelo menos 70% de acertos')).toBeVisible();

    // Volta da lição: a bolinha é pintada, ele anda e deixa patinhas.
    await finish(page, [['vel-0', 1]]);
    await expect(page.locator('.sq-otto')).toHaveAttribute('data-anda', 'true', { timeout: 10_000 });
    await page.waitForTimeout(550);
    await shot('2-andando');
    await sitsOn(page, 'Gráficos do movimento');
    await expect(page.locator('[data-trecho="vel-1"][data-pisada=false]')).toHaveCount(0);
    await expect(page.locator('[data-trecho="vel-2"][data-pisada=true]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Começar' })).toBeVisible();

    // Nota baixa: ele não sai do lugar e pede para refazer.
    await finish(page, [['vel-1', 0.5]]);
    await sitsOn(page, 'Gráficos do movimento');
    await expect(page.getByText('você tirou 50%, precisa de 70%')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Refazer' })).toBeVisible();
    await page.waitForTimeout(500);
    await shot('3-nota-baixa');

    // Unidade pronta fica dobrada e abre no toque.
    await finish(page, [['vel-1', 1], ['vel-2', 0.9], ['vel-3', 0.9], ['for-0', 1]]);
    await sitsOn(page, 'Primeira lei de Newton');
    await expect(step(page, 'Velocidade média')).toHaveCount(0);
    await page.waitForTimeout(700);
    await shot('4-meio');
    // Longe do Otto aparece o botão que volta para ele.
    await page.locator('main').evaluate((m) => m.scrollTo({ top: m.scrollHeight }));
    if (viewport.width < 700) {
      await page.waitForTimeout(400);
      await shot('4b-longe');
      await page.getByRole('button', { name: 'Voltar pro Otto' }).click();
      await expect(page.locator('.sq-otto > button')).toBeInViewport({ ratio: 1 });
    }
    await page.getByRole('button', { name: 'Abrir Velocidade' }).click();
    await expect(step(page, 'Velocidade média')).toBeVisible();
    await page.getByRole('button', { name: 'Fechar Velocidade' }).click();
    await expect(step(page, 'Velocidade média')).toHaveCount(0);

    // Desafio, e depois a caixa no fim.
    await finish(page, [['for-1', 1], ['for-2', 1], ['for-3', 1]]);
    await sitsOn(page, 'Desafio da unidade');
    await expect(page.locator('.sq-passo[data-desafio] .lucide path').first()).toBeVisible();
    await page.waitForTimeout(700);
    await shot('5-desafio');
    await finish(page, [['for-4', 1]]);
    await expect(page.getByText('Trilha completa')).toBeVisible();
    await expect(page.locator('.sq-otto')).toHaveAttribute('data-caixa', 'true', { timeout: 15_000 });
    await page.waitForTimeout(700);
    await shot('6-fim');

    expect(errors).toEqual([]);
  });
}

test('trilha: o botão abre a lição e "reduzir movimento" troca a caminhada por ele já no lugar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'light');
  await page.goto('#/trilha/trk');
  await finish(page, [['vel-0', 1]]);
  await sitsOn(page, 'Gráficos do movimento');
  await page.getByRole('button', { name: 'Começar' }).click();
  await expect(page).toHaveURL(/licao\/vel-1/);
});
