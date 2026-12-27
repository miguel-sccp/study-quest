import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  buildEnemCheckRequest, buildEnemQuestionsRequest, ENEM_CHECK_BATCH, enemProblems, parseEnemCheck, buildEssayRequest, extractJson, newId, nowIso, parseEnemQuestions, parseEssayGrade, usesInLastWeek,
  type AiRouter, type EnemArea, type EnemQuestion, type EssayGrade, type Repo,
} from '@sq/core';
import { usePlan } from './premium';
import { inUserLang } from './aiLang';
import { t } from './i18n';

/** Redações corrigidas e simulados ENEM ficam só no aparelho (tabela de configurações). */
export interface EssayRecord { id: string; createdAt: string; theme: string; essay: string; grade: EssayGrade }
export interface EnemMockRecord {
  id: string; createdAt: string; areas: EnemArea[];
  /** 'real' = questões de provas oficiais (lib/realExams.ts); 'turma' = simulado do professor; sem valor = criadas pela IA. */
  kind?: 'ia' | 'real' | 'turma';
  /** Simulado da turma: id no servidor (a nota vai para o professor ao terminar) e o título que o professor deu. */
  classExamId?: string;
  title?: string;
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

export async function gradeEssay(repo: Repo, router: AiRouter, theme: string, essay: string): Promise<EssayRecord> {
  const res = await router.chat('essay', inUserLang(buildEssayRequest(theme, essay), ESSAY_LANG_NOTE), { parse: (r) => parseEssayGrade(extractJson(r.text)) });
  const rec: EssayRecord = { id: newId('ess_'), createdAt: nowIso(), theme: theme.trim(), essay: essay.trim(), grade: res.value };
  const list = await repo.getSetting<EssayRecord[]>(ESSAYS, []);
  await repo.setSetting(ESSAYS, [rec, ...list].slice(0, 50));
  return rec;
}

/**
 * O simulado criado pela IA está liberado para todos? No teste de 27/12/2026, 5 de 20 gabaritos vieram
 * errados. Agora cada questão passa por uma segunda conferência (abaixo), mas até ela ser provada com a
 * IA de verdade só o dono e os moderadores veem a opção. As provas reais ficam para todos.
 */
export const AI_MOCK_FOR_EVERYONE = false;

/** Quantas questões a mais pedir por área, para sobrar depois da conferência. */
const EXTRA_PER_AREA = 1;

/**
 * Questões inéditas no estilo do ENEM. Um pedido de IA por área cria as questões; as com defeito visível
 * (conta que não fecha, fonte inventada) saem na hora; depois a IA resolve as que sobraram sem ver o
 * gabarito, em blocos de até 12, e só fica a questão em que as duas respostas batem.
 * São 6 pedidos para as 4 áreas (4 criando + 2 conferindo). Bloco que não deu para conferir não é usado.
 */
export async function generateEnemQuestions(router: AiRouter, areas: EnemArea[], perArea: number, onProgress: (done: number) => void): Promise<EnemQuestion[]> {
  const drafts: EnemQuestion[] = [];
  const seed = new Date().toLocaleString('pt-BR');
  const steps = areas.length + 1;
  for (const [i, area] of areas.entries()) {
    onProgress(i);
    const res = await router.chat('enem', buildEnemQuestionsRequest(area, perArea + EXTRA_PER_AREA, `${seed} #${i}`), { parse: (r) => parseEnemQuestions(extractJson(r.text), area) });
    drafts.push(...res.value.filter((q) => !enemProblems(q).length));
  }
  onProgress(areas.length);
  const checked: EnemQuestion[] = [];
  let failure: unknown = null;
  for (let i = 0; i < drafts.length; i += ENEM_CHECK_BATCH) {
    const batch = drafts.slice(i, i + ENEM_CHECK_BATCH);
    const { request, orders } = buildEnemCheckRequest(batch);
    try {
      const res = await router.chat('enem_check', request, { parse: (r) => parseEnemCheck(extractJson(r.text), batch, orders) });
      checked.push(...res.value);
    } catch (e) {
      failure = e; // sem conferência, sem questão
    }
  }
  onProgress(steps);
  const kept = areas.flatMap((area) => checked.filter((q) => q.area === area).slice(0, perArea));
  if (!kept.length) throw failure ?? new Error(t('Nenhuma questão passou na conferência desta vez. Tente de novo ou faça um simulado de provas reais.'));
  return kept;
}

export async function createEnemMock(repo: Repo, router: AiRouter, areas: EnemArea[], perArea: number, onProgress: (done: number) => void): Promise<EnemMockRecord> {
  const questions = await generateEnemQuestions(router, areas, perArea, onProgress);
  const rec: EnemMockRecord = { id: newId('enem_'), createdAt: nowIso(), areas, questions, answers: questions.map(() => null), finishedAt: null, timeMs: 0 };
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
