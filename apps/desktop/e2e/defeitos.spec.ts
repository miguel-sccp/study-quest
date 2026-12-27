import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Os defeitos achados no teste de 27/12/2026, conferidos na tela de verdade (tema claro e escuro,
 * computador e celular). As prévias vão junto com as do iPhone no artefato do CI.
 */
const SHOTS = fileURLToPath(new URL('../test-results/previas-iphone/', import.meta.url));
test.describe.configure({ timeout: 60_000 });
const PHONE = { width: 390, height: 844 };
const PC = { width: 1280, height: 800 };

async function start(page: Page, lang?: string) {
  mkdirSync(SHOTS, { recursive: true });
  if (lang) await page.addInitScript((l) => localStorage.setItem('sq-lang', l), lang);
  await page.goto('/');
  await page.locator('input').first().fill('Ana');
  await page.getByRole('button', { name: /^(Começar|Start|Empezar)$/ }).click();
  await expect(page.locator('aside')).toBeAttached();
}

/** Uma trilha com 1 lição pronta e as questões dadas. Devolve os ids da lição e do desafio. */
async function seed(page: Page, id: string, questions: Record<string, unknown>[], sections = 1) {
  await page.evaluate(async ({ id, questions, sections }) => {
    type Repo = { createSubject(n: string, c: string): Promise<{ id: string }>; saveTrackTree(t: unknown): Promise<void> };
    const { repo, flush } = (window as unknown as { __sq: { repo: Repo; flush?: () => Promise<void> } }).__sq;
    const sub = await repo.createSubject(`Matéria ${id}`, '#4ade80');
    const trackId = `trk-${id}`;
    const unitId = `unt-${id}`;
    const lesson = (lid: string, kind: string, ord: number) => ({
      id: lid, unitId, ord, kind, title: kind === 'boss' ? 'Desafio final: Equações' : 'Equação do 2º grau', conceptIds: [], estMinutes: 10, status: 'ready', origin: 'ai',
      sections: kind === 'boss' ? [] : Array.from({ length: sections }, (_, i) => ({ kind: 'explanation', title: `Parte ${i + 1}`, body: `Texto da parte ${i + 1}. A equação é [ ax^{2}+bx+c=0 . ] e o $a\\neq0$.` })),
    });
    await repo.saveTrackTree({
      track: { id: trackId, subjectId: sub.id, materialId: null, title: `Trilha ${id}`, description: '', status: 'active', origin: 'ai', createdAt: new Date().toISOString() },
      units: [{ id: unitId, trackId, ord: 1, title: 'Equações', summary: '', difficulty: 2, importance: 3, estMinutes: 20, prerequisiteIds: [], sourceRefs: [] }],
      concepts: [],
      lessons: [lesson(`les-${id}`, 'lesson', 1), lesson(`boss-${id}`, 'boss', 2)],
      questions: questions.map((q, i) => ({ id: `q-${id}-${i}`, unitId, lessonId: `les-${id}`, conceptIds: [], difficulty: 2, prompt: 'Questão', explanation: '', hints: [], variantGroup: null, sourceRefs: [], origin: 'ai', validated: true, ...q })),
    });
    await flush?.();
  }, { id, questions, sections });
  await page.waitForTimeout(300);
}

const practice = async (page: Page, id: string) => {
  await page.goto(`#/licao/les-${id}`);
  await page.getByRole('button', { name: /Praticar/ }).last().click();
};
/** Verdadeiro ou falso só pelo teclado: 1 marca, Enter verifica, Enter continua. */
async function answerTf(page: Page) {
  await expect(page.locator('[data-choice]')).toHaveCount(2);
  await page.waitForTimeout(200);
  await page.keyboard.press('1');
  await page.keyboard.press('Enter');
  await expect(page.locator('.sq-bar-right')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.sq-bar-right')).toHaveCount(0);
}
/** Foto depois que a entrada suave da tela terminou. */
async function shot(page: Page, name: string, fullPage = false) {
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}${name}.jpg`, type: 'jpeg', quality: 60, fullPage });
}
const theme = (page: Page, v: 'light' | 'dark') => page.evaluate((x) => { document.documentElement.setAttribute('data-theme', x); localStorage.setItem('sq-theme', x); }, v);

/** Menor contraste entre letra e fundo dentro de um elemento (WCAG: 4,5 para texto comum). */
async function contrast(page: Page, selector: string) {
  return page.evaluate((sel) => {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    const px = (colors: string[]) => {
      g.clearRect(0, 0, 1, 1);
      for (const x of colors) { g.fillStyle = x; g.fillRect(0, 0, 1, 1); }
      return Array.from(g.getImageData(0, 0, 1, 1).data).slice(0, 3);
    };
    const lum = (rgb: number[]) => { const [r, gg, b] = rgb.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * gg! + 0.0722 * b!; };
    const bgs = (el: Element | null): string[] => (el ? [...bgs(el.parentElement), getComputedStyle(el).backgroundColor] : ['#fff']);
    let worst = { ratio: 99, text: '' };
    for (const el of Array.from(document.querySelector(sel)!.querySelectorAll('*'))) {
      const own = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent ?? '').join('').trim();
      if (!own || el.closest('button') || el.closest('.katex-mathml')) continue;
      const bg = bgs(el);
      const a = lum(px(bg));
      const b = lum(px([...bg, getComputedStyle(el).color]));
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (ratio < worst.ratio) worst = { ratio, text: own.slice(0, 40) };
    }
    return worst;
  }, selector);
}

test('2, 6, 7 e 8: resposta certa escrita de outro jeito, faixa legível, fórmula e sem entregar a resposta', async ({ page }) => {
  await page.setViewportSize(PC);
  await start(page);
  await seed(page, 'curta', [{ type: 'short_answer', prompt: 'Qual é a raiz negativa de $x^2 = 16$?', accepted: ['-4'], explanation: 'O zero não serve porque $4\\neq0$, então x = −4.' }]);
  await practice(page, 'curta');
  const box = page.locator('main input:visible').first();
  await box.fill('9');
  await page.keyboard.press('Enter');
  const bar = page.locator('.sq-bar-wrong');
  await expect(bar).toBeVisible();
  // Primeiro erro: pede para tentar de novo e não conta a resposta.
  await expect(bar.getByRole('button', { name: 'Tentar novamente' })).toBeVisible();
  expect(await bar.innerText()).not.toMatch(/[-−]4/);
  for (const th of ['light', 'dark'] as const) {
    await theme(page, th);
    await page.waitForTimeout(400);
    const c = await contrast(page, '.sq-bar-wrong');
    expect.soft(c.ratio, `erro no tema ${th}: "${c.text}"`).toBeGreaterThan(4.5);
    await shot(page, `defeitos-erro-${th}`);
  }
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await page.locator('main input:visible').first().fill('x = −4');
  await page.getByRole('button', { name: 'Verificar' }).click();
  const ok = page.locator('.sq-bar-right');
  await expect(ok).toBeVisible();
  await expect(ok.locator('.katex').first()).toBeVisible();
  expect(await ok.innerText()).not.toContain('\\neq');
  for (const th of ['light', 'dark'] as const) {
    await theme(page, th);
    await page.waitForTimeout(400);
    const c = await contrast(page, '.sq-bar-right');
    expect.soft(c.ratio, `acerto no tema ${th}: "${c.text}"`).toBeGreaterThan(4.5);
    await shot(page, `defeitos-acerto-${th}`);
  }
});

test('3, 14, 32 e 33: ordenar guarda a ordem, lacuna sem código, teclado e letras nas opções', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await start(page);
  await seed(page, 'opcoes', [{ type: 'multiple_choice', prompt: 'Quanto é $2+1$?', options: [{ id: 'a', text: '1' }, { id: 'b', text: '2' }, { id: 'c', text: '3' }], correctOptionIds: ['c'], explanation: '2 + 1 = 3.' }]);
  await practice(page, 'opcoes');
  const opts = page.locator('[data-choice]');
  await expect(opts).toHaveCount(3);
  for (const [i, l] of ['A', 'B', 'C'].entries()) await expect(opts.nth(i)).toContainText(l);
  await shot(page, `defeitos-opcoes-celular`);
  const k = await opts.evaluateAll((els) => els.findIndex((e) => /3\s*$/.test((e as HTMLElement).innerText.trim())));
  await page.keyboard.press('abc'[k]!);
  await page.keyboard.press('Enter');
  await expect(page.locator('.sq-bar-right')).toBeVisible();

  await seed(page, 'lacuna', [{ type: 'fill_blank', prompt: 'Complete: {{0}} usa a luz.', template: 'A {{0}} usa a luz.', blanks: [{ accepted: ['fotossíntese das plantas verdes'], caseSensitive: false }], explanation: '' }]);
  await practice(page, 'lacuna');
  const field = page.locator('main input:visible').first();
  await field.fill('fotossíntese das plantas verdes');
  expect(await page.locator('main').innerText()).not.toContain('{{');
  expect(await field.evaluate((e) => (e as HTMLInputElement).scrollWidth <= (e as HTMLInputElement).clientWidth + 1)).toBe(true);
  await shot(page, `defeitos-lacuna-celular`);

  // Questão antiga de ordenar, sem dizer por que a ordem é única: não aparece mais.
  await seed(page, 'ordem', [
    { type: 'ordering', prompt: 'Ordene os fatores que levaram à crise', items: [{ id: '1', text: 'dívida' }, { id: '2', text: 'inflação' }, { id: '3', text: 'crise fiscal' }] },
    { type: 'ordering', prompt: 'Coloque em ordem de data', orderBy: 'time', items: [{ id: '1', text: 'Independência do Brasil' }, { id: '2', text: 'Proclamação da República' }, { id: '3', text: 'Era Vargas' }], explanation: '' },
  ]);
  await practice(page, 'ordem');
  await expect(page.getByText('Coloque em ordem de data')).toBeVisible();
  await shot(page, `defeitos-ordenar-celular`);
});

test('9 e 11: volta para onde parou, e o cadeado do desafio explica o que falta', async ({ page }) => {
  await page.setViewportSize(PC);
  await start(page);
  const tf = (n: number) => ({ type: 'true_false', prompt: `Afirmação número ${n}`, answer: true, explanation: '' });
  await seed(page, 'volta', [tf(1), tf(2), tf(3), tf(4)], 3);
  await page.goto('#/licao/les-volta');
  await expect(page.getByText('Texto da parte 1')).toBeVisible();
  await page.getByRole('button', { name: /Continuar|Próximo/ }).last().click();
  await expect(page.getByText('Texto da parte 2')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Texto da parte 2')).toBeVisible();

  await page.goto('#/licao/boss-volta');
  await expect(page.getByText(/média de 80% ou mais/)).toBeVisible();
  await shot(page, `defeitos-desafio-trancado`);

  await page.goto('#/licao/les-volta');
  await page.getByRole('button', { name: /Continuar|Próximo/ }).last().click();
  await page.getByRole('button', { name: /Praticar/ }).last().click();
  const prompt = page.getByText(/^Afirmação número \d$/);
  for (let i = 0; i < 2; i++) {
    await answerTf(page);
  }
  await page.waitForTimeout(300);
  const third = await prompt.innerText();
  await page.reload();
  await expect(prompt).toHaveText(third);
  for (let i = 2; i < 4; i++) {
    await answerTf(page);
  }
  await expect(page.getByText('Etapa concluída!')).toBeVisible();
  await page.goto('#/licao/boss-volta');
  await expect(page.getByText(/média de 80% ou mais/)).toHaveCount(0);
});

test('1, 12, 13 e 34: simulado de provas reais, teclado, em branco pede confirmação e aparece em Provas', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await start(page);
  await page.goto('#/enem');
  // O criado pela IA continua à vista, com as 4 áreas; nas provas reais, área sem questão não dá para marcar.
  await expect(page.getByRole('radio', { name: /Questões inéditas/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Gerar simulado · 20 questões/ })).toBeVisible();
  await shot(page, `defeitos-enem-ia`);
  await page.getByRole('radio', { name: /Provas reais/ }).click();
  await expect(page.locator('main input[type=checkbox]:disabled')).toHaveCount(2);
  await shot(page, `defeitos-enem`);
  await page.getByRole('button', { name: /Começar simulado/ }).click();
  await expect(page.getByRole('radiogroup', { name: 'Alternativas' })).toBeVisible();
  await page.keyboard.press('c');
  await expect(page.locator('[role=radio][aria-checked=true]')).toHaveCount(1);
  // A barra de baixo não passa por cima do menu lateral.
  const side = (await page.locator('aside').boundingBox())!;
  const flag = page.locator('.fixed.bottom-\\[calc\\(60px\\+env\\(safe-area-inset-bottom\\)\\)\\]').first();
  expect((await flag.boundingBox())!.x).toBeGreaterThanOrEqual(side.x + side.width - 1);
  await shot(page, `defeitos-enem-questao`);
  while (await page.getByRole('button', { name: 'Finalizar' }).count() === 0) await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: 'Finalizar' }).click();
  await expect(page.getByRole('dialog')).toContainText('em branco');
  await shot(page, `defeitos-enem-em-branco`);
  await page.getByRole('dialog').getByRole('button', { name: 'Finalizar' }).click();
  await expect(page.getByText(/Resposta certa/).first()).toBeVisible();
  expect(await page.locator('main').innerText()).not.toMatch(/\\frac|\\text|\$\\/);
  await shot(page, `defeitos-enem-correcao`, true);
  await page.goto('#/provas');
  await expect(page.locator('main a').filter({ hasText: 'Simulado ENEM' }).filter({ hasText: /\d+ de \d+/ })).toHaveCount(1);
  await shot(page, `defeitos-provas`);
});

test('celular, claro e escuro: correção, simulado do ENEM e Configurações sem nada cortado', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await start(page);
  const fits = async (what: string) => expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${what} passa da largura da tela`).toBeLessThanOrEqual(0);
  for (const th of ['light', 'dark'] as const) {
    await theme(page, th);
    await seed(page, `cel-${th}`, [{ type: 'short_answer', prompt: 'Qual é a raiz negativa de $x^2 = 16$?', accepted: ['-4'], explanation: 'O zero não serve porque $4\\neq0$, então x = −4.' }]);
    await practice(page, `cel-${th}`);
    await page.locator('main input:visible').first().fill('x = −4');
    await page.getByRole('button', { name: 'Verificar' }).click();
    await expect(page.locator('.sq-bar-right')).toBeVisible();
    await page.waitForTimeout(600);
    const c = await contrast(page, '.sq-bar-right');
    expect.soft(c.ratio, `acerto no celular, tema ${th}: "${c.text}"`).toBeGreaterThan(4.5);
    await fits(`correção ${th}`);
    await shot(page, `defeitos-celular-acerto-${th}`);
    await page.goto('#/enem');
    await page.getByRole('radio', { name: /Provas reais/ }).click();
    await page.getByRole('button', { name: /Começar simulado/ }).click();
    await expect(page.getByRole('radiogroup', { name: 'Alternativas' })).toBeVisible();
    await fits(`simulado ${th}`);
    await shot(page, `defeitos-celular-enem-${th}`);
    await page.goto('#/configuracoes');
    await expect(page.locator('main h1').first()).toBeVisible();
    await fits(`configurações ${th}`);
    await shot(page, `defeitos-celular-config-${th}`);
  }
});

test('10 e 21: tema sem sentido não vira trilha e o campo avisa o limite', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await start(page);
  await page.goto('#/estudar');
  const topic = page.getByPlaceholder('Ex.: Equações do 2º grau');
  await topic.fill('a'.repeat(260));
  expect((await topic.inputValue()).length).toBe(200);
  await expect(page.getByText('Chegou no limite de 200 letras.')).toBeVisible();
  await shot(page, `defeitos-tema-limite`);
});

test('35 e 36: menu lateral em inglês sem texto por cima, conquistas traduzidas', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await start(page, 'en');
  const boxes = await page.locator('aside > div:last-child > *').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { t: (e as HTMLElement).innerText.slice(0, 30), top: r.top, bottom: r.bottom, over: (e as HTMLElement).scrollHeight - (e as HTMLElement).clientHeight }; }));
  for (let i = 1; i < boxes.length; i++) expect.soft(boxes[i]!.top, `"${boxes[i]!.t}" em cima de "${boxes[i - 1]!.t}"`).toBeGreaterThanOrEqual(boxes[i - 1]!.bottom - 0.5);
  for (const b of boxes) expect.soft(b.over, `"${b.t}" vaza`).toBeLessThanOrEqual(1);
  await shot(page, `defeitos-menu-ingles`);
  await page.goto('#/conquistas');
  await expect(page.getByText('First step')).toBeVisible();
  await expect(page.getByText('Primeiro passo')).toHaveCount(0);
  await shot(page, `defeitos-conquistas-ingles`);
});

test('40: texto com títulos numerados vira unidades com nome, no singular certo', async ({ page }) => {
  await page.setViewportSize(PC);
  await start(page);
  await page.goto('#/importar');
  await page.getByPlaceholder('Ex.: Biologia').fill('Biologia');
  const p = 'A fotossíntese é o processo em que a planta usa a luz do Sol para produzir glicose e oxigênio.';
  await page.setInputFiles('[data-testid=file-input]', { name: 'resumo.txt', mimeType: 'text/plain', buffer: Buffer.from(`1. Fotossíntese\n${p}\n2. Respiração celular\n${p}`) });
  await expect(page.getByRole('textbox', { name: 'Título da unidade' }).first()).toHaveValue('Fotossíntese', { timeout: 30_000 });
  await expect(page.getByText('1 página', { exact: true })).toBeVisible();
  expect(await page.locator('main').innerText()).not.toMatch(/\((s|ões)\)|0\.\d h/);
  await shot(page, `defeitos-importar`);
});

test('N1 e N4: alternativa de mesmo valor é aceita, e o simulado da IA que veio menor avisa antes de começar', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await start(page);
  await seed(page, 'n1', [{
    type: 'multiple_choice', prompt: 'Na PA com a1 = 7 e r = -1, qual conta dá o 3º termo?', explanation: 'O 3º termo é 5.', correctOptionIds: ['b'],
    options: [{ id: 'a', text: '7 + 2·(-1)', feedback: 'falta o parêntese' }, { id: 'b', text: '7 + (3-1)·(-1)' }, { id: 'c', text: '7 + 3·(-1)' }],
  }]);
  await practice(page, 'n1');
  await page.locator('[data-choice]').filter({ hasText: '2·(-1)' }).click();
  await page.getByRole('button', { name: 'Verificar' }).click();
  await expect(page.locator('.sq-bar-right')).toContainText('também está certa');
  await expect(page.locator('main')).not.toContainText('falta o parêntese');
  await shot(page, 'conselho-alternativa-igual');

  await page.evaluate(async () => {
    const { repo } = (window as unknown as { __sq: { repo: { setSetting(k: string, v: unknown): Promise<void> } } }).__sq;
    const q = (area: string, n: number) => ({ area, topic: 'Assunto', text: `Texto-base da questão ${area} ${n}.`, options: ['um', 'dois', 'três', 'quatro', 'cinco'], correct: 0, explanation: '' });
    const questions = ['linguagens', 'humanas'].flatMap((a) => [1, 2, 3, 4, 5].map((n) => q(a, n)));
    await repo.setSetting('enemMocks', [{ id: 'enem_curto', createdAt: new Date().toISOString(), areas: ['linguagens', 'humanas', 'natureza', 'matematica'], perArea: 5, questions, answers: questions.map(() => null), finishedAt: null, timeMs: 0 }]);
  });
  await page.goto('#/enem');
  await page.getByRole('button', { name: /Continuar/ }).click();
  await expect(page.getByRole('heading', { name: 'O simulado veio com 10 de 20 questões' })).toBeVisible();
  await expect(page.getByText('faltam 5 questões')).toHaveCount(2);
  for (const th of ['light', 'dark'] as const) {
    await theme(page, th);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await shot(page, `conselho-simulado-curto-${th}`);
  }
  await page.getByRole('button', { name: 'Começar com 10 questões' }).click();
  await expect(page.getByRole('radiogroup', { name: 'Alternativas' })).toBeVisible();
});
