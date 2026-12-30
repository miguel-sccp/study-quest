import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AiError, buildEnemCheckRequest, buildEnemQuestionsRequest, ENEM_CHECK_BATCH, enemProblems, essayLines, parseEnemCheck, buildEssayRequest, extractJson, newId, nowIso, parseEnemQuestions, parseEssayGrade, usesInLastWeek,
  type AiRouter, type EnemArea, type EnemQuestion, type EssayGrade, type Repo,
} from '@sq/core';
import { usePlan } from './premium';
import { inUserLang } from './aiLang';
import { t } from './i18n';

/** Redações corrigidas e simulados ENEM ficam só no aparelho (tabela de configurações). */
export interface EssayRecord { id: string; createdAt: string; theme: string; essay: string; grade: EssayGrade }
export interface EnemMockRecord {
  id: string; createdAt: string; areas: EnemArea[];
  /** Questões pedidas por área (criadas pela IA). Serve para saber se veio menos; os simulados antigos não têm. */
  perArea?: number;
  /** 'real' = questões de provas oficiais (lib/realExams.ts); 'turma' = simulado do professor; sem valor = criadas pela IA. */
  kind?: 'ia' | 'real' | 'turma';
  /** Simulado da turma: id no servidor (a nota vai para o professor ao terminar) e o título que o professor deu. */
  classExamId?: string;
  title?: string;
  /** Quando o aluno abriu pela primeira vez (para o tempo limite do simulado da turma). */
  startedAt?: string;
  /** Simulado da turma terminado, mas com as respostas ainda sem chegar ao servidor (é ele que corrige). */
  unsent?: boolean;
  questions: (EnemQuestion & { source?: { exam: string; year: number; booklet?: string; number: number; url: string } })[];
  answers: (number | null)[]; finishedAt: string | null; timeMs: number;
}

const ESSAYS = 'enemEssays';
const MOCKS = 'enemMocks';
/** No plano grátis: 1 correção de redação e 1 simulado ENEM por semana. */
export const FREE_PER_WEEK = 1;

export function useEssays(repo: Repo) {
  return useQuery({ queryKey: [ESSAYS], queryFn: () => repo.getSetting<EssayRecord[]>(ESSAYS, []) });
}
export function useEnemMocks(repo: Repo) {
  return useQuery({ queryKey: [MOCKS], queryFn: () => repo.getSetting<EnemMockRecord[]>(MOCKS, []) });
}

/** Quanto do limite semanal já foi usado e se ainda pode usar. */
export function useWeeklyGate(dates: string[] | undefined) {
  const premium = !!usePlan();
  const used = usesInLastWeek(dates ?? []);
  return { premium, used, allowed: premium || used < FREE_PER_WEEK };
}

/** A redação é corrigida pelas regras do ENEM (em português); só os comentários vão no idioma do aluno. */
export const ESSAY_LANG_NOTE = 'Corrija a redação pelas regras do ENEM para textos em português (inclusive a competência 1, norma padrão da língua portuguesa); só os comentários e o resumo vão nesse idioma.';

/**
 * Corrige a redação. Zero só vale quando duas correções concordam, e zero pelo tamanho nunca vale, porque
 * quem conta as linhas é o app: no teste de 27/12/2026 o mesmo texto tirou 0 e, em seguida, 480. A segunda
 * correção só é pedida nesses casos. Se ela não vier, nada é guardado e a correção da semana não é gasta.
 */
export async function gradeEssay(repo: Repo, router: AiRouter, theme: string, essay: string): Promise<EssayRecord> {
  const lines = essayLines(essay);
  const ask = () => router.chat('essay', inUserLang(buildEssayRequest(theme, essay), ESSAY_LANG_NOTE), { parse: (r) => parseEssayGrade(extractJson(r.text), lines) });
  let res = await ask().catch((e: unknown) => {
    if (e instanceof AiError && e.code === 'invalid_response') return null;
    throw e;
  });
  if (!res) {
    res = await ask();
    if (res.value.total === 0) throw new AiError('invalid_response', t('A correção não ficou confiável desta vez. Tente de novo: ela não foi descontada.'));
  } else if (res.value.total === 0) res = await ask();
  const rec: EssayRecord = { id: newId('ess_'), createdAt: nowIso(), theme: theme.trim(), essay: essay.trim(), grade: res.value };
  const list = await repo.getSetting<EssayRecord[]>(ESSAYS, []);
  await repo.setSetting(ESSAYS, [rec, ...list].slice(0, 50));
  return rec;
}

/** Quantas questões a mais pedir por área, para sobrar depois da conferência. */
const EXTRA_PER_AREA = 1;

/** Erros em que pedir de novo não adianta (sem conta, sem cota, sem IA). */
const FINAL_ERRORS = new Set(['login', 'quota', 'premium', 'no_provider', 'not_available', 'no_key', 'auth', 'budget']);
const isFinal = (e: unknown) => e instanceof AiError && FINAL_ERRORS.has(e.code);

/** Confere um bloco. Se a resposta falhar, tenta mais uma vez em duas metades: uma conferência perdida levava duas áreas inteiras. */
async function checkBatch(router: AiRouter, batch: EnemQuestion[], retry = true): Promise<{ ok: EnemQuestion[]; failure: unknown }> {
  const { request, orders } = buildEnemCheckRequest(batch);
  try {
    const res = await router.chat('enem_check', request, { parse: (r) => parseEnemCheck(extractJson(r.text), batch, orders) });
    return { ok: res.value, failure: null };
  } catch (e) {
    if (!retry || isFinal(e)) return { ok: [], failure: e }; // sem conferência, sem questão
    const half = Math.ceil(batch.length / 2);
    const parts = [batch.slice(0, half), batch.slice(half)].filter((p) => p.length);
    const out = { ok: [] as EnemQuestion[], failure: null as unknown };
    for (const p of parts) {
      const r = await checkBatch(router, p, false);
      out.ok.push(...r.ok);
      out.failure = r.failure ?? out.failure;
      if (isFinal(r.failure)) break;
    }
    return out;
  }
}

/**
 * Questões inéditas no estilo do ENEM. No teste de 27/12/2026, 5 de 20 gabaritos vieram errados, por isso
 * cada questão agora passa por uma segunda conferência. Um pedido de IA por área cria as questões; as com defeito visível
 * (conta que não fecha, fonte inventada) saem na hora; depois a IA resolve as que sobraram sem ver o
 * gabarito, em blocos de até 12, e só fica a questão em que as duas respostas batem.
 * São 6 pedidos para as 4 áreas (4 criando + 2 conferindo), e mais 2 para cada conferência que falhar.
 * `perArea` pode ser um número por área, para completar um simulado que veio com menos questões.
 */
export async function generateEnemQuestions(router: AiRouter, areas: EnemArea[], perArea: number | Partial<Record<EnemArea, number>>, onProgress: (done: number) => void): Promise<EnemQuestion[]> {
  const wanted = (a: EnemArea) => (typeof perArea === 'number' ? perArea : (perArea[a] ?? 0));
  const drafts: EnemQuestion[] = [];
  const seed = new Date().toLocaleString('pt-BR');
  let failure: unknown = null;
  for (const [i, area] of areas.entries()) {
    onProgress(i);
    try {
      const res = await router.chat('enem', buildEnemQuestionsRequest(area, wanted(area) + EXTRA_PER_AREA, `${seed} #${i}`), { parse: (r) => parseEnemQuestions(extractJson(r.text), area) });
      drafts.push(...res.value.filter((q) => !enemProblems(q).length));
    } catch (e) {
      // Uma área que falhou não derruba as outras: ela aparece como faltando, com o botão de completar.
      if (isFinal(e)) throw e;
      failure = e;
    }
  }
  onProgress(areas.length);
  const checked: EnemQuestion[] = [];
  for (let i = 0; i < drafts.length; i += ENEM_CHECK_BATCH) {
    const r = await checkBatch(router, drafts.slice(i, i + ENEM_CHECK_BATCH));
    checked.push(...r.ok);
    failure = r.failure ?? failure;
    if (isFinal(r.failure)) break;
  }
  onProgress(areas.length + 1);
  const kept = areas.flatMap((area) => checked.filter((q) => q.area === area).slice(0, wanted(area)));
  if (!kept.length) throw failure ?? new Error(t('Nenhuma questão passou na conferência desta vez. Tente de novo ou faça um simulado de provas reais.'));
  return kept;
}

export async function createEnemMock(repo: Repo, router: AiRouter, areas: EnemArea[], perArea: number, onProgress: (done: number) => void): Promise<EnemMockRecord> {
  const questions = await generateEnemQuestions(router, areas, perArea, onProgress);
  const rec: EnemMockRecord = { id: newId('enem_'), createdAt: nowIso(), areas, perArea, questions, answers: questions.map(() => null), finishedAt: null, timeMs: 0 };
  await saveEnemMock(repo, rec);
  return rec;
}

/** Áreas do simulado da IA que vieram com menos questões que o pedido, e quantas faltam em cada uma. */
export function missingInMock(m: EnemMockRecord): { area: EnemArea; missing: number }[] {
  if ((m.kind && m.kind !== 'ia') || !m.perArea) return [];
  return m.areas.map((area) => ({ area, missing: m.perArea! - m.questions.filter((q) => q.area === area).length })).filter((x) => x.missing > 0);
}

/** Cria só o que faltou, no mesmo simulado (não conta outro na semana). Vale antes da primeira resposta. */
export async function completeEnemMock(repo: Repo, router: AiRouter, m: EnemMockRecord, onProgress: (done: number) => void): Promise<EnemMockRecord> {
  const missing = missingInMock(m);
  if (!missing.length || m.answers.some((a) => a != null)) return m;
  const more = await generateEnemQuestions(router, missing.map((x) => x.area), Object.fromEntries(missing.map((x) => [x.area, x.missing])), onProgress);
  const seen = new Set(m.questions.map((q) => q.text));
  const all = [...m.questions, ...more.filter((q) => !seen.has(q.text))];
  const questions = m.areas.flatMap((area) => all.filter((q) => q.area === area));
  const rec: EnemMockRecord = { ...m, questions, answers: questions.map(() => null) };
  await saveEnemMock(repo, rec);
  return rec;
}

export async function saveEnemMock(repo: Repo, rec: EnemMockRecord): Promise<void> {
  const list = await repo.getSetting<EnemMockRecord[]>(MOCKS, []);
  await repo.setSetting(MOCKS, [rec, ...list.filter((m) => m.id !== rec.id)].slice(0, 30));
}

/** Acertos de um simulado ENEM (em branco conta como erro). */
export function enemScore(m: Pick<EnemMockRecord, 'questions' | 'answers'>): { right: number; total: number; pct: number } {
  const right = m.questions.filter((q, i) => m.answers[i] === q.correct).length;
  const total = m.questions.length;
  return { right, total, pct: total ? Math.round((right / total) * 100) : 0 };
}

export function useRefreshEnem() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: [ESSAYS] }), qc.invalidateQueries({ queryKey: [MOCKS] })]);
}
