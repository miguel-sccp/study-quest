import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  buildEnemQuestionsRequest, buildEssayRequest, extractJson, newId, nowIso, parseEnemQuestions, parseEssayGrade, usesInLastWeek,
  type AiRouter, type EnemArea, type EnemQuestion, type EssayGrade, type Repo,
} from '@sq/core';
import { usePlan } from './premium';
import { inUserLang } from './aiLang';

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

/** Gera o simulado: um pedido por área, em sequência (mostra o progresso). */
/** Questões inéditas no estilo do ENEM, criadas pela IA: um pedido por área, em sequência. */
export async function generateEnemQuestions(router: AiRouter, areas: EnemArea[], perArea: number, onProgress: (done: number) => void): Promise<EnemQuestion[]> {
  const questions: EnemQuestion[] = [];
  const seed = new Date().toLocaleString('pt-BR');
  for (const [i, area] of areas.entries()) {
    onProgress(i);
    const res = await router.chat('enem', buildEnemQuestionsRequest(area, perArea, `${seed} #${i}`), { parse: (r) => parseEnemQuestions(extractJson(r.text), area) });
    questions.push(...res.value.slice(0, perArea));
  }
  onProgress(areas.length);
  return questions;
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

export function useRefreshEnem() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: [ESSAYS] }), qc.invalidateQueries({ queryKey: [MOCKS] })]);
}
