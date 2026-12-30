import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** O visual novo, de ponta a ponta: o Início e uma lição inteira, no computador e no celular, claro e escuro. As fotos vão no artefato do CI. */
const SHOTS = fileURLToPath(new URL('../test-results/previas-iphone/', import.meta.url));
test.describe.configure({ timeout: 90_000 });

const SECTIONS = [
  { kind: 'intro', title: 'O que é velocidade média', body: 'Você sai de casa às 7h e chega na escola às 7h30. No caminho teve semáforo, subida e descida. A **velocidade média** ignora tudo isso: ela só olha a distância total e o tempo total.\n\nSe a escola fica a 15 km, você andou 15 km em meia hora.' },
  { kind: 'formula', title: 'A fórmula', body: '', formula: 'v_m = \\frac{\\Delta s}{\\Delta t}', variables: [{ symbol: 'v_m', meaning: 'velocidade média' }, { symbol: '\\Delta s', meaning: 'distância percorrida' }, { symbol: '\\Delta t', meaning: 'tempo gasto' }] },
  { kind: 'worked_example', title: 'Um ônibus na estrada', body: 'Um ônibus percorre 180 km em 3 horas. Qual a velocidade média?', steps: ['Separe os dados: $\\Delta s = 180$ km e $\\Delta t = 3$ h.', 'Divida a distância pelo tempo: $180 \\div 3$.', 'O resultado é $60$ km/h.'] },
  { kind: 'check', title: '', body: '', check: { prompt: 'Uma moto anda 90 km em 2 horas. Qual a velocidade média?', options: ['180 km/h', '45 km/h', '92 km/h'], correct: 1, explanation: 'Divida a distância pelo tempo: 90 ÷ 2 = 45 km/h.' } },
];
const QUESTIONS = [
  { type: 'multiple_choice', prompt: 'Um trem percorre 240 km em 4 horas. Qual a velocidade média dele?', options: [{ id: 'a', text: '40 km/h' }, { id: 'b', text: '60 km/h' }, { id: 'c', text: '80 km/h' }, { id: 'd', text: '960 km/h' }], correctOptionIds: ['b'], explanation: '240 ÷ 4 = 60 km/h.' },
  { type: 'multiple_choice', prompt: 'A 50 km/h, quanto tempo leva para andar 100 km?', options: [{ id: 'a', text: '30 minutos' }, { id: 'b', text: '1 hora' }, { id: 'c', text: '2 horas' }, { id: 'd', text: '5 horas' }], correctOptionIds: ['c'], explanation: 'O tempo é a distância dividida pela velocidade: 100 ÷ 50 = 2 horas.' },
];

async function start(page: Page, first?: { name: string; mode: string }) {
  mkdirSync(SHOTS, { recursive: true });
  await page.goto('/');
  if (first) { await setTheme(page, first.mode); await page.waitForTimeout(900); expect(await page.locator('.sq-folha').evaluate((e) => e.getBoundingClientRect().right - innerWidth), 'folha passa da tela').toBeLessThanOrEqual(0); await page.screenshot({ path: `${SHOTS}visual-${first.name}-00-boas-vindas.jpg`, type: 'jpeg', quality: 70 }); }
  await page.locator('input').first().fill('Ana');
  await page.getByRole('button', { name: /^Começar$/ }).click();
  await expect(page.locator('aside')).toBeAttached();
}

async function seed(page: Page) {
  await page.evaluate(async ({ SECTIONS, QUESTIONS }) => {
    type Repo = { createSubject(n: string, c: string): Promise<{ id: string }>; saveTrackTree(t: unknown): Promise<void> };
    const { repo, flush } = (window as unknown as { __sq: { repo: Repo; flush?: () => Promise<void> } }).__sq;
    const add = async (id: string, title: string, lessonTitles: string[]) => {
      const sub = await repo.createSubject(title, '#4ade80');
      await repo.saveTrackTree({
        track: { id: `trk-${id}`, subjectId: sub.id, materialId: null, title, description: '', status: 'active', origin: 'ai', createdAt: new Date().toISOString() },
        units: [{ id: `unt-${id}`, trackId: `trk-${id}`, ord: 1, title: 'Começo', summary: '', difficulty: 2, importance: 3, estMinutes: 20, prerequisiteIds: [], sourceRefs: [] }],
        concepts: [],
        lessons: lessonTitles.map((x, i) => ({ id: `les-${id}-${i}`, unitId: `unt-${id}`, ord: i + 1, kind: 'lesson', title: x, conceptIds: [], estMinutes: 8, status: 'ready', origin: 'ai', sections: SECTIONS })),
        questions: QUESTIONS.map((q, i) => ({ id: `q-${id}-${i}`, unitId: `unt-${id}`, lessonId: `les-${id}-0`, conceptIds: [], difficulty: 2, hints: [], variantGroup: null, sourceRefs: [], origin: 'ai', validated: true, ...q })),
      });
    };
    await add('fis', 'Física: movimento', ['Velocidade média', 'Aceleração', 'Queda livre', 'Gráficos do movimento']);
    await add('his', 'Era Vargas', ['A Revolução de 1930', 'O Estado Novo', 'As leis do trabalho']);
    await flush?.();
  }, { SECTIONS, QUESTIONS });
  await page.waitForTimeout(300);
}

const setTheme = (page: Page, v: string) => page.evaluate((x) => { document.documentElement.setAttribute('data-theme', x); localStorage.setItem('sq-theme', x); }, v);

for (const [name, viewport, mode] of [
  ['pc-claro', { width: 1360, height: 860 }, 'light'], ['pc-escuro', { width: 1360, height: 860 }, 'dark'],
  ['celular-claro', { width: 390, height: 844 }, 'light'], ['celular-escuro', { width: 390, height: 844 }, 'dark'],
] as const) {
  test(`visual novo: ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await start(page, { name, mode });
    const shot = async (id: string, fullPage = false) => {
      await setTheme(page, mode);
      await page.waitForTimeout(900);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `sobra para o lado em ${id}`).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `${SHOTS}visual-${name}-${id}.jpg`, type: 'jpeg', quality: 80, fullPage });
    };
    await shot('0-inicio-vazio');
    await seed(page);
    await page.reload(); // o Início guarda a consulta por um tempo
    await expect(page.getByText('Continue daqui')).toBeVisible({ timeout: 15_000 });
    await shot('1-inicio');
    await shot('1-inicio-inteiro', true);

    await page.goto('#/licao/les-fis-0');
    const notice = page.getByText('Esta lição foi escrita por IA');
    await expect(notice).toBeVisible();
    await shot('2-licao-texto');
    const next = page.getByRole('button', { name: /^Continuar$/ }).last();
    await next.click();
    await expect(notice).toHaveCount(0);
    await shot('3-licao-formula');
    await next.click();
    await shot('4-licao-exemplo');
    // O exemplo mostra um passo por vez.
    for (let i = 0; i < 8 && !(await page.getByRole('radio').count()); i++) await page.getByRole('button', { name: /Próximo passo|Ver|Continuar/ }).last().click();
    await expect(page.getByRole('radio')).toHaveCount(3);
    await shot('5-licao-pergunta');
    await page.getByRole('radio').nth(1).click();
    await shot('6-licao-pergunta-certa');
    await page.getByRole('button', { name: /Praticar/ }).last().click();

    await expect(page.locator('[data-choice]')).toHaveCount(4);
    // O aviso de IA já apareceu na leitura: não repete nas questões da lição.
    await expect(page.getByText('Estas questões foram escritas por IA')).toHaveCount(0);
    await shot('7-questao');
    let first = true;
    for (let k = 0; k < 4 && (await page.getByText('Etapa concluída!').count()) + (await page.getByText('Quase lá').count()) === 0; k++) {
      const train = await page.getByText('Um trem percorre').count();
      await page.locator('[data-choice]', { hasText: train ? '60 km/h' : '2 horas' }).first().click();
      await page.getByRole('button', { name: 'Verificar' }).click();
      await expect(page.locator('.sq-bar-right')).toBeVisible();
      if (first) await shot('8-questao-certa');
      await page.getByRole('button', { name: 'Continuar' }).last().click();
      await page.waitForTimeout(400);
      first = false;
    }
    await expect(page.getByText('Etapa concluída!')).toBeVisible();
    await shot('9-fim');
    await page.goto('#/trilha/trk-fis');
    await expect(page.locator('.sq-etapa[data-feita=true]')).toHaveCount(1);
    await shot('9b-trilha');

    // Errar: o gatinho fica calmo e a resposta certa aparece.
    await page.goto('#/licao/les-his-0');
    await page.getByRole('button', { name: 'Ver lição inteira' }).click();
    await page.getByRole('button', { name: /Praticar/ }).last().click();
    await page.locator('[data-choice]', { hasText: /40 km\/h|30 minutos/ }).first().click();
    await page.getByRole('button', { name: 'Verificar' }).click();
    await expect(page.locator('.sq-bar-wrong')).toBeVisible();
    await shot('10-questao-errada');
  });

  test(`visual novo, outras telas: ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await start(page);
    await seed(page);
    await page.reload();
    for (const [route, id] of [['/biblioteca', 'biblioteca'], ['/trilha/trk-fis', 'trilha'], ['/estudar', 'estudar'], ['/premium', 'premium'], ['/enem', 'enem'], ['/redacao', 'redacao'], ['/provas', 'provas'], ['/revisar', 'revisar'], ['/turmas', 'turmas'], ['/social', 'social'], ['/perfil', 'perfil'], ['/conquistas', 'conquistas'], ['/configuracoes', 'configuracoes'], ['/importar', 'importar']] as const) {
      await page.goto(`#${route}`);
      await setTheme(page, mode);
      await page.waitForTimeout(700);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `sobra para o lado em ${id}`).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `${SHOTS}visual-${name}-t-${id}.jpg`, type: 'jpeg', quality: 70 });
    }
    // Escolha da raça: a fala muda com a raça que está debaixo do mouse.
    await page.goto('#/');
    await page.getByRole('button', { name: 'Personalizar o gatinho' }).click();
    await page.getByRole('radio', { name: /Siamês/ }).hover();
    await expect(page.locator('[data-fala-raca]')).toHaveText('Eu falo muito porque tenho muita razão.');
    await setTheme(page, mode);
    await page.waitForTimeout(500);
    // Nada da barra de baixo aparece por cima da janela.
    expect(await page.locator('nav[aria-label="Navegação"] a svg').evaluateAll((els) => els.filter((e) => { const r = e.getBoundingClientRect(); if (!r.width) return false; const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!top?.closest('nav'); }).length), 'ícone por cima da janela').toBe(0);
    await page.screenshot({ path: `${SHOTS}visual-${name}-t-racas.jpg`, type: 'jpeg', quality: 70 });
  });
}

/** O que o conselho apontou em 27/12/2026: provas cortadas no celular, abertura de lição sempre igual e lição sem gato. */
test('provas com histórico cabe no celular, e a lição antiga abre sem a frase de sempre', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  await page.evaluate(async () => {
    type Repo = { createSubject(n: string, c: string): Promise<{ id: string }>; saveTrackTree(t: unknown): Promise<void>; saveExam(e: unknown): Promise<void>; saveMockExam(m: unknown): Promise<void> };
    const { repo, flush } = (window as unknown as { __sq: { repo: Repo; flush?: () => Promise<void> } }).__sq;
    const now = new Date().toISOString();
    const long = 'Revisão geral de Biologia para a prova do quarto bimestre com cadeia alimentar e ciclos';
    await repo.saveExam({ id: 'exm-1', name: long, subjectId: null, date: new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10), time: '07:30', unitIds: [], materialIds: [], estQuestions: 20, difficulty: 3, targetPct: 70, notes: long, createdAt: now });
    for (const n of [1, 2]) await repo.saveMockExam({ id: `mck-${n}`, name: `${long} ${n}`, config: { trackIds: [], unitIds: [], count: 0, difficulty: 'any', timeLimitMin: 30, targetPct: 70 }, questionIds: [], answers: {}, result: n === 1 ? { score: 0.8, correct: 8, total: 10, timeMs: 1000, perQuestion: [] } : null, startedAt: null, finishedAt: null, createdAt: now });
    const sub = await repo.createSubject('Biologia', '#4ade80');
    const text = 'Uma **cadeia alimentar** mostra quem come quem, do capim até a onça.';
    await repo.saveTrackTree({
      track: { id: 'trk-b', subjectId: sub.id, materialId: null, title: 'Cadeia alimentar', description: '', status: 'active', origin: 'ai', createdAt: now },
      units: [{ id: 'unt-b', trackId: 'trk-b', ord: 1, title: 'Começo', summary: '', difficulty: 2, importance: 3, estMinutes: 20, prerequisiteIds: [], sourceRefs: [] }],
      concepts: [], questions: [],
      lessons: [{ id: 'les-b', unitId: 'unt-b', ord: 1, kind: 'lesson', title: 'O que é cadeia alimentar', conceptIds: [], estMinutes: 8, status: 'ready', origin: 'ai', sections: [
        { kind: 'intro', title: 'Objetivo da lição', body: `Nesta lição você vai aprender o que é uma cadeia alimentar. ${text}` },
        { kind: 'explanation', title: 'Quem produz', body: text },
        { kind: 'check', body: '', check: { prompt: 'Quem ocupa o primeiro nível trófico?', options: ['Os produtores', 'Os herbívoros', 'Os predadores'], correct: 0, explanation: 'As plantas fazem o próprio alimento.' } },
      ] }],
    });
    await flush?.();
  });
  await page.reload();
  await page.goto('#/provas');
  await expect(page.getByText('Histórico de simulados')).toBeVisible();
  await page.waitForTimeout(700);
  // "main" esconde o que passa da borda: por isso mede cada pedaço, e não a rolagem da página.
  const cut = await page.locator('main *').evaluateAll((els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1; }).map((e) => e.className.toString().slice(0, 60)));
  await page.screenshot({ path: `${SHOTS}conselho-provas.jpg`, type: 'jpeg', quality: 80, fullPage: true });
  expect(cut, 'cortado na direita').toEqual([]);

  await page.goto('#/licao/les-b');
  await expect(page.getByText('mostra quem come quem')).toBeVisible();
  await expect(page.getByText(/Nesta lição você vai aprender|Objetivo da lição/)).toHaveCount(0);
  await expect(page.locator('.sq-canto')).toBeVisible();
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${SHOTS}conselho-licao-abertura.jpg`, type: 'jpeg', quality: 80 });
  const next = page.getByRole('button', { name: /^Continuar$/ }).last();
  await next.click();
  await expect(page.locator('.sq-canto')).toHaveCount(0);
  await next.click();
  await page.getByRole('radio').first().click();
  await expect(page.locator('.sq-canto .sq-humor-feliz')).toBeVisible();
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${SHOTS}conselho-licao-pergunta.jpg`, type: 'jpeg', quality: 80 });
});
