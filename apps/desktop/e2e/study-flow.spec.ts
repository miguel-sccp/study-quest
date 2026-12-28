import { expect, test, type Page } from '@playwright/test';
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FX = fileURLToPath(new URL('../../../packages/ingest/test/fixtures/', import.meta.url));

/** Answers whatever question is on screen: types `text` in a text field or picks option 1. */
async function answer(page: Page, text: string) {
  const box = page.locator('input:visible:not([type=file]):not([type=checkbox]):not([type=radio]), textarea:visible').first();
  if (await box.count()) await box.fill(text);
  else await page.keyboard.press('1');
}

async function importFile(page: Page, file: string) {
  await page.goto('#/importar');
  await page.setInputFiles('[data-testid=file-input]', FX + file);
  await page.getByRole('button', { name: 'Criar trilha' }).click({ timeout: 120_000 });
  await page.waitForURL(/plano/);
}

test.describe.configure({ mode: 'serial' });

test('onboarding, import, plan, lesson, persistence, exams, backup', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));

  await page.goto('/');
  await page.getByPlaceholder('Seu nome ou apelido').fill('Ana');
  await page.getByRole('button', { name: 'Começar' }).click();

  // Import a PDF into a new subject and review the detected structure.
  await page.goto('#/importar');
  await page.getByPlaceholder('Ex.: Biologia').fill('Biologia');
  await page.setInputFiles('[data-testid=file-input]', FX + 'apostila.pdf');
  await expect(page.getByRole('textbox', { name: 'Título da unidade' }).nth(1)).toHaveValue('Capítulo 2 — Membrana plasmática', { timeout: 60_000 });
  await page.getByRole('button', { name: 'Criar trilha' }).click();
  await page.waitForURL(/plano/);
  await expect(page.getByText('Dá tempo', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Salvar plano/ }).click();
  await expect(page.getByText('Plano salvo!')).toBeVisible();

  // First lesson: read, then the offline cloze generated from the material's definition.
  await page.getByText('Trilha').first().click();
  await page.getByRole('button', { name: 'Começar' }).first().click();
  await expect(page.getByText('A célula é a menor unidade estrutural')).toBeVisible();
  // In the browser the ready-made "IA do Study Quest" is offered (own keys stay desktop-only).
  await page.getByRole('button', { name: 'Gerar exercícios' }).click();
  await expect(page.getByRole('dialog').getByText('Será enviado para:')).toBeVisible();
  await expect(page.getByRole('dialog').getByText('IA do Study Quest').first()).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.getByRole('button', { name: 'Praticar' }).click();
  // Ferramentas durante o exercício: abrem por cima e fecham sem perder a questão.
  await page.getByRole('button', { name: 'Ferramentas', exact: true }).click();
  const tools = page.getByRole('dialog', { name: 'Ferramentas' });
  await expect(tools.getByRole('tab', { name: /calculadorazinha/ })).toBeVisible();
  await tools.getByRole('tab', { name: /tradutorzinho/ }).click();
  await tools.getByRole('button', { name: 'Fechar', exact: true }).click();
  await expect(tools).toBeHidden();
  await answer(page, 'célula');
  await page.getByRole('button', { name: 'Verificar' }).click();
  await expect(page.getByText('Acertou!')).toBeVisible();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByText('Etapa concluída!')).toBeVisible();
  await expect(page.getByText('Conquista:')).toBeVisible();

  // Progress survives a reload (SQLite image in IndexedDB, written ~50 ms after each action).
  await page.waitForTimeout(300);
  await page.goto('/');
  await page.reload();
  await expect(page.getByText('32 de 100 XP para o nível 2')).toBeVisible();
  await expect(page.getByText(/1 de 9 etapas/)).toBeVisible();

  await page.goto('#/conquistas');
  await expect(page.getByText(/^Conquistada em/)).toHaveCount(1);

  // Other formats, including a scanned page read by offline OCR.
  await importFile(page, 'slides.pptx');
  await importFile(page, 'scanned.pdf');
  await page.goto('#/biblioteca');
  await expect(page.getByText('scanned', { exact: true }).first()).toBeVisible();

  // Exam + mock exam with no feedback until the end.
  await page.goto('#/provas');
  await page.getByRole('button', { name: /Nova prova/ }).click();
  await page.getByRole('dialog').locator('input').first().fill('P1 Biologia');
  await page.getByRole('dialog').getByRole('button', { name: 'Salvar' }).click();
  // Prova nova: o app oferece montar uma trilha para estudar para ela (0.2.11).
  await expect(page.getByRole('dialog').getByRole('button', { name: /Estudar pra essa prova/ })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Agora não' }).click();
  await expect(page.getByText('P1 Biologia')).toBeVisible();
  await page.getByRole('button', { name: /Novo simulado/ }).click();
  await page.getByRole('dialog').getByText('apostila', { exact: true }).click();
  await page.getByRole('button', { name: /Criar e começar/ }).click();
  await page.waitForURL(/simulado/);
  // Waits for each question to be on screen before answering (the route renders after the URL changes).
  const counter = page.getByText(/^Questão \d+ de \d+$/);
  await expect(counter).toHaveText(/^Questão 1 de/);
  const total = Number((await counter.textContent())!.match(/de (\d+)/)![1]);
  for (let i = 1; i <= total; i++) {
    await expect(counter).toHaveText(`Questão ${i} de ${total}`);
    await answer(page, 'célula');
    if (i < total) await page.getByRole('button', { name: /Próxima/ }).click();
  }
  await page.getByRole('button', { name: 'Entregar simulado' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Entregar$/ }).click();
  await expect(page.getByText('Desempenho por conteúdo')).toBeVisible();

  // Backup round-trip.
  await page.goto('#/configuracoes');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Exportar backup/ }).click()]);
  const file = test.info().outputPath('backup.json');
  await dl.saveAs(file);
  expect(statSync(file).size).toBeGreaterThan(1000);
  await page.locator('input[type=file]').setInputFiles(file);
  await page.getByRole('button', { name: /Substituir meus dados/ }).click();
  await expect(page.getByText('Backup restaurado.')).toBeVisible();
  await page.goto('#/biblioteca');
  await expect(page.getByText('slides', { exact: true }).first()).toBeVisible();

  // Idioma: trocar para inglês e espanhol muda as telas na hora; voltar ao português.
  await page.goto('#/configuracoes');
  await page.getByLabel('Idioma do app').selectOption('en');
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
  await page.getByLabel('App language').selectOption('es');
  await expect(page.getByRole('heading', { name: 'Configuración', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Configuración', exact: true })).toBeVisible();
  await page.getByLabel('Idioma de la app').selectOption('pt');
  await expect(page.getByRole('heading', { name: 'Configurações', exact: true })).toBeVisible();

  expect(errors).toEqual([]);
});

test('terminal de código: JavaScript roda dentro do app, com a mesma política de segurança', async ({ page }) => {
  await page.goto('/');
  // Texto, para o import rodar no navegador (e não ser convertido pelo Playwright).
  const out = await page.evaluate(
    `import('/src/lib/codeRunner.ts').then((m) => m.runJavaScript('const n = Number(prompt()); console.log("dobro", n * 2);', '21\\n'))`,
  );
  expect(out).toEqual({ output: 'dobro 42\n' });
});
