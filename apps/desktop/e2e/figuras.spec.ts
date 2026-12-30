import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Questões com imagem: cada desenho no exercício, no computador e no celular, claro e escuro. As fotos vão no artefato do CI. */
const SHOTS = fileURLToPath(new URL('../test-results/previas-iphone/', import.meta.url));
test.describe.configure({ timeout: 90_000 });
test.use({ actionTimeout: 10_000 });

const mc = (prompt: string, options: string[], right: number, figure: unknown, explanation = '') => ({ type: 'multiple_choice', prompt, options: options.map((text, i) => ({ id: 'abcde'[i], text })), correctOptionIds: ['abcde'[right]], explanation, figure });
const num = (prompt: string, answer: number, unit: string, figure: unknown, explanation = '') => ({ type: 'numeric', prompt, answer, unit, explanation, figure });

const Q: Record<string, unknown> = {
  cadeia: mc('Que ser vivo falta na cadeia alimentar do esquema?', ['Sapo', 'Coelho', 'Cogumelo', 'Peixe'], 0, { kind: 'chain', loop: false, items: ['Capim', 'Gafanhoto', 'Sapo', 'Cobra'], hide: 2 }, 'O sapo come o gafanhoto e serve de alimento para a cobra.'),
  barras: mc('Numa escola de exemplo, a biblioteca anotou os empréstimos. Em que mês do gráfico houve mais empréstimos?', ['Março', 'Abril', 'Maio', 'Junho'], 1, { kind: 'chart', style: 'bars', title: 'Livros emprestados na escola', unit: 'livros', data: [{ label: 'Março', value: 12 }, { label: 'Abril', value: 20 }, { label: 'Maio', value: 15 }, { label: 'Junho', value: 9 }] }),
  parabola: mc('Quais são as raízes da função do gráfico?', ['$-1$ e $3$', '$1$ e $-3$', '$0$ e $2$', '$-3$ e $0$'], 0, { kind: 'graph', a: 1, b: -2, c: -3 }),
  triangulo: num('Quanto mede a hipotenusa do triângulo da figura?', 10, 'cm', { kind: 'right_triangle', legs: [8, 6], hyp: null, unit: 'cm' }),
  tempo: mc('Que fato falta na linha do tempo?', ['Estado Novo', 'Proclamação da República', 'Golpe de 1964'], 0, { kind: 'timeline', events: [{ year: 1930, text: 'Revolução de 1930' }, { year: 1934, text: 'Nova Constituição' }, { year: 1937, text: 'Estado Novo' }, { year: 1945, text: 'Fim do Estado Novo' }], hide: 2, hideYear: false }),
  ciclo: mc('Que etapa falta no ciclo da água do esquema?', ['Condensação', 'Fotossíntese', 'Fusão'], 0, { kind: 'chain', loop: true, items: ['Evaporação', 'Condensação', 'Precipitação', 'Infiltração no solo'], hide: 1 }),
  circuito: num('Qual é a corrente no circuito da figura?', 2, 'A', { kind: 'circuit', mode: 'series', volts: 12, ohms: [4, 2] }),
  atomo: num('Quantos elétrons de valência tem o átomo da figura?', 1, 'elétron', { kind: 'atom', symbol: 'Na', shells: [2, 8, 1], hideName: false }),
  paralelo: num('Qual é a resistência equivalente do circuito da figura?', 4, 'Ω', { kind: 'circuit', mode: 'parallel', volts: 24, ohms: [12, 12, 12] }),
  serie3: num('Qual é a resistência equivalente do circuito da figura?', 18, 'Ω', { kind: 'circuit', mode: 'series', volts: 9, ohms: [10, 5, 3] }),
  forcas: num('Qual é a aceleração do bloco da figura?', 3, 'm/s²', { kind: 'forces', right: 20, left: 8, mass: 4 }),
  angulos: num('Quanto mede o ângulo que falta na figura?', 70, '°', { kind: 'angles', values: [50, 60, null] }),
  obtuso: num('Quanto mede o ângulo que falta na figura?', 25, '°', { kind: 'angles', values: [120, 35, null] }),
  retangulo: num('Qual é a área do terreno da figura?', 40, 'm²', { kind: 'rectangle', width: 8, height: 5, unit: 'm' }),
  circulo: mc('Qual é a área do círculo da figura?', ['$25\\pi$ cm²', '$10\\pi$ cm²', '$5\\pi$ cm²'], 0, { kind: 'circle', radius: 5, unit: 'cm' }),
  fracao: mc('Que fração da figura está pintada?', ['$\\frac{3}{8}$', '$\\frac{5}{8}$', '$\\frac{3}{5}$'], 0, { kind: 'fraction', total: 8, filled: 3 }),
  fracao10: mc('Que fração da figura está pintada?', ['$\\frac{7}{10}$', '$\\frac{3}{10}$', '$\\frac{3}{7}$'], 0, { kind: 'fraction', total: 10, filled: 7 }),
  reta: num('Na reta da figura, qual é a distância entre os pontos A e B?', 5, '', { kind: 'number_line', from: -5, to: 5, points: [{ label: 'A', value: -3 }, { label: 'B', value: 2 }] }),
  linha: num('No gráfico, qual foi a diferença entre a temperatura de quarta e a de sexta?', 7, '°C', { kind: 'chart', style: 'line', title: 'Temperatura ao meio-dia', unit: '°C', data: [{ label: 'Seg', value: 24 }, { label: 'Ter', value: 26 }, { label: 'Qua', value: 29 }, { label: 'Qui', value: 25 }, { label: 'Sex', value: 22 }] }),
  deitadas: mc('No gráfico, qual região de exemplo produziu menos energia?', ['Vale do Rio Comprido', 'Litoral', 'Serra'], 1, { kind: 'chart', style: 'bars', title: 'Energia produzida por região', unit: 'GWh', data: [{ label: 'Vale do Rio Comprido', value: 340 }, { label: 'Serra', value: 210 }, { label: 'Litoral', value: 95 }, { label: 'Planalto Central do Norte', value: 180 }] }),
  linear: mc('Qual é a função representada no gráfico?', ['$f(x) = 2x + 1$', '$f(x) = x + 2$', '$f(x) = -2x + 1$'], 0, { kind: 'graph', a: 0, b: 2, c: 1 }),
  processo: mc('Que etapa falta no esquema da digestão?', ['Estômago', 'Pulmão', 'Coração'], 0, { kind: 'chain', loop: false, items: ['Boca', 'Esôfago', 'Estômago', 'Intestino delgado', 'Intestino grosso'], hide: 2 }),
  elemento: mc('Conte os elétrons. De qual elemento é o átomo da figura?', ['Cálcio', 'Potássio', 'Argônio'], 0, { kind: 'atom', symbol: 'Ca', shells: [2, 8, 8, 2], hideName: true }),
};
/** As que aparecem na foto inteira das telas; as outras são conferidas do mesmo jeito, só com foto do desenho. */
const MAIN = ['cadeia', 'barras', 'parabola', 'triangulo', 'tempo', 'ciclo', 'circuito', 'atomo'];

async function start(page: Page) {
  mkdirSync(SHOTS, { recursive: true });
  await page.goto('/');
  await page.locator('input').first().fill('Ana');
  await page.getByRole('button', { name: /^Começar$/ }).click();
  await expect(page.locator('aside')).toBeAttached();
}

/** Uma trilha para cada questão: assim nenhuma lição começa bloqueada. */
async function seed(page: Page) {
  await page.evaluate(async (Q) => {
    type Repo = { createSubject(n: string, c: string): Promise<{ id: string }>; saveTrackTree(t: unknown): Promise<void>; saveMockExam(m: unknown): Promise<void> };
    const { repo, flush } = (window as unknown as { __sq: { repo: Repo; flush?: () => Promise<void> } }).__sq;
    const now = new Date().toISOString();
    const sub = await repo.createSubject('Imagens', '#4ade80');
    const ids = Object.keys(Q);
    for (const id of ids) {
      await repo.saveTrackTree({
        track: { id: `trk-${id}`, subjectId: sub.id, materialId: null, title: id, description: '', status: 'active', origin: 'ai', createdAt: now },
        units: [{ id: `unt-${id}`, trackId: `trk-${id}`, ord: 1, title: 'Começo', summary: '', difficulty: 2, importance: 3, estMinutes: 20, prerequisiteIds: [], sourceRefs: [] }],
        concepts: [],
        lessons: [{ id: `les-${id}`, unitId: `unt-${id}`, ord: 1, kind: 'lesson', title: id, conceptIds: [], estMinutes: 8, status: 'ready', origin: 'ai', sections: [{ kind: 'intro', title: 'Imagens', body: 'Um texto curto só para a lição existir.' }] }],
        questions: [{ id: `q-${id}`, unitId: `unt-${id}`, lessonId: `les-${id}`, conceptIds: [], difficulty: 2, hints: [], variantGroup: null, sourceRefs: [], origin: 'ai', validated: true, ...(Q[id] as object) }],
      });
    }
    await repo.saveMockExam({ id: 'mck-f', name: 'Simulado com imagem', config: { trackIds: ['trk-barras', 'trk-triangulo'], unitIds: ['unt-barras', 'unt-triangulo'], count: 2, difficulty: 'any', timeLimitMin: 30, targetPct: 70 }, questionIds: ['q-barras', 'q-triangulo'], answers: {}, result: null, startedAt: null, finishedAt: null, createdAt: now });
    await flush?.();
  }, Q);
  await page.waitForTimeout(300);
}
const setTheme = (page: Page, v: string) => page.evaluate((x) => { document.documentElement.setAttribute('data-theme', x); localStorage.setItem('sq-theme', x); }, v);

async function open(page: Page, id: string) {
  // Passa pela biblioteca: trocar só o número da lição no endereço deixaria a questão anterior aberta.
  await page.goto('#/biblioteca');
  await page.goto(`#/licao/les-${id}`);
  await page.getByRole('button', { name: /Praticar/ }).last().click();
  await expect(page.locator('[data-figure]')).toBeVisible();
}

for (const [name, viewport, mode] of [
  ['pc-claro', { width: 1360, height: 860 }, 'light'], ['pc-escuro', { width: 1360, height: 860 }, 'dark'],
  ['celular-claro', { width: 390, height: 844 }, 'light'], ['celular-escuro', { width: 390, height: 844 }, 'dark'],
] as const) {
  test(`questões com imagem: ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await start(page);
    await seed(page);
    for (const id of Object.keys(Q)) {
      await open(page, id);
      await setTheme(page, mode);
      await page.waitForTimeout(250);
      const fig = page.locator('[data-figure]');
      // Nada passa da tela nem do quadro, e nenhum texto da figura encosta em outro.
      const bad = await fig.evaluate((el) => {
        const out: string[] = [];
        if (document.documentElement.scrollWidth > innerWidth) out.push('sobra para o lado');
        const box = el.getBoundingClientRect();
        const texts = [...el.querySelectorAll('text, span')].filter((x) => x.textContent!.trim() && !x.querySelector('span')).map((x) => ({ s: x.textContent!, r: x.getBoundingClientRect() })).filter((x) => x.r.width);
        for (const { s, r } of texts) if (r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1) out.push(`"${s}" fora do quadro`);
        texts.forEach((a, i) => texts.slice(i + 1).forEach((b) => {
          const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
          const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
          if (w > 3 && h > 5) out.push(`"${a.s}" em cima de "${b.s}"`);
        }));
        return out;
      });
      expect(bad, id).toEqual([]);
      if (MAIN.includes(id)) await page.screenshot({ path: `${SHOTS}figura-${name}-${id}.jpg`, type: 'jpeg', quality: 82 });
      else await fig.screenshot({ path: `${SHOTS}figura-${name}-${id}.jpg`, type: 'jpeg', quality: 82 });
    }
  });
}

test('a imagem tem descrição que não conta a resposta, e continua lá depois de responder', async ({ page }) => {
  await start(page);
  await seed(page);
  await open(page, 'cadeia');
  await expect(page.getByRole('img', { name: 'Esquema: Capim → Gafanhoto → ? → Cobra.' })).toBeVisible();
  await expect(page.locator('[data-figure]')).not.toContainText('Sapo');
  await page.locator('[data-choice]', { hasText: 'Sapo' }).click();
  await page.getByRole('button', { name: 'Verificar' }).click();
  await expect(page.locator('.sq-bar-right')).toBeVisible();
  await expect(page.locator('[data-figure]')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}figura-pc-depois-de-responder.jpg`, type: 'jpeg', quality: 82 });
  // A mesma questão, com a mesma imagem, dentro de um simulado montado pelo aluno.
  await page.goto('#/simulado/mck-f');
  await expect(page.locator('[data-figure="chart"]')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}figura-pc-simulado.jpg`, type: 'jpeg', quality: 82 });
});
