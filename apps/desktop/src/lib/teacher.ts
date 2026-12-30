import { useEffect, useRef } from 'react';
import { nowIso, type EnemArea, type Repo } from '@sq/core';
import { cloud, cloudError, listClasses } from './cloud';
import { computeMonthlyReport } from './monthlyReport';
import type { EnemMockRecord } from './enem';
import { t } from './i18n';

/**
 * Versão de professor. O dono da turma vê, no painel: quem estudou na semana (XP da semana), em qual
 * matéria a turma mais erra no mês e as notas dos simulados da turma. O aluno é avisado disso ao entrar.
 */

export interface ClassMemberStats { userId: string; name: string; username: string | null; weekXp: number; lastWeekXp: number; lastSeen: string | null }
export interface ClassSubject { subject: string; answered: number; wrong: number; students: number; wrongPct: number }
export interface ClassExam {
  id: string; classId: string; className: string; title: string; kind: 'real' | 'ia' | 'proprio'; areas: EnemArea[]; due: string | null; createdAt: string;
  isOwner: boolean; questions: EnemMockRecord['questions'] | null; myCorrect: number | null; myTotal: number | null; doneCount: number | null; avgPct: number | null;
}
export interface ClassExamResult { userId: string; name: string; username: string | null; correct: number; total: number; finishedAt: string }

/** O que aparece para o aluno antes de entrar numa turma. */
export { TEACHER_SEES_PLUS as TEACHER_SEES } from './teacherPlan';

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await cloud().rpc(fn, args);
  if (error) {
    if (/not_owner/.test(error.message)) throw new Error(t('Só o professor da turma vê isso.'));
    if (/not_member/.test(error.message)) throw new Error(t('Você não está nessa turma.'));
    if (/too_many_exams/.test(error.message)) throw new Error(t('A turma chegou ao limite de 100 simulados. Apague alguns antigos.'));
    throw cloudError(error);
  }
  return data as T;
}

export async function classOverview(classId: string): Promise<ClassMemberStats[]> {
  const rows = await call<{ user_id: string; display_name: string; username: string | null; week_xp: number; last_week_xp: number; last_seen: string | null }[]>('class_overview', { p_class: classId });
  return (rows ?? []).map((r) => ({ userId: r.user_id, name: r.display_name, username: r.username, weekXp: r.week_xp, lastWeekXp: r.last_week_xp, lastSeen: r.last_seen }));
}

export async function classSubjects(classId: string): Promise<ClassSubject[]> {
  const rows = await call<{ subject: string; answered: number; wrong: number; students: number }[]>('class_subjects', { p_class: classId });
  return (rows ?? []).map((r) => ({ ...r, answered: Number(r.answered), wrong: Number(r.wrong), students: Number(r.students), wrongPct: Number(r.answered) ? Number(r.wrong) / Number(r.answered) : 0 }));
}

export async function myClassExams(): Promise<ClassExam[]> {
  const rows = await call<{
    id: string; class_id: string; class_name: string; title: string; kind: 'real' | 'ia' | 'proprio'; areas: EnemArea[]; due: string | null; created_at: string;
    is_owner: boolean; questions: EnemMockRecord['questions'] | null; my_correct: number | null; my_total: number | null; done_count: number | null; avg_pct: number | null;
  }[]>('my_class_exams');
  return (rows ?? []).map((r) => ({
    id: r.id, classId: r.class_id, className: r.class_name, title: r.title, kind: r.kind, areas: r.areas, due: r.due, createdAt: r.created_at,
    isOwner: r.is_owner, questions: r.questions, myCorrect: r.my_correct, myTotal: r.my_total,
    doneCount: r.done_count == null ? null : Number(r.done_count), avgPct: r.avg_pct == null ? null : Number(r.avg_pct),
  }));
}

export async function classExamResults(examId: string): Promise<ClassExamResult[]> {
  const rows = await call<{ user_id: string; display_name: string; username: string | null; correct: number; total: number; finished_at: string }[]>('class_exam_results_for', { p_exam: examId });
  return (rows ?? []).map((r) => ({ userId: r.user_id, name: r.display_name, username: r.username, correct: r.correct, total: r.total, finishedAt: r.finished_at }));
}

export async function createClassExam(a: { classId: string; title: string; kind: 'real' | 'ia' | 'proprio'; areas: EnemArea[]; questions: EnemMockRecord['questions']; due: string | null }): Promise<string> {
  return call<string>('create_class_exam', { p_class: a.classId, p_title: a.title, p_kind: a.kind, p_areas: a.areas, p_questions: a.questions, p_due: a.due });
}
/**
 * Simulados da turma com as ferramentas desligadas pelo professor. Se o servidor ainda não tiver
 * essa função (versão antiga do banco) ou estiver sem internet, nada fica bloqueado.
 */
export async function blockedToolExams(): Promise<Set<string>> {
  try {
    const rows = await call<{ id: string; tools_allowed: boolean }[]>('my_class_exam_settings');
    return new Set((rows ?? []).filter((r) => r.tools_allowed === false).map((r) => r.id));
  } catch {
    return new Set();
  }
}
export const setClassExamTools = (examId: string, allowed: boolean) => call<void>('set_class_exam_tools', { p_exam: examId, p_allowed: allowed });
/** Tempo limite (min) dos simulados da turma que têm um. Sem a função no servidor ou sem internet, ninguém fica com limite. */
export async function classExamLimits(): Promise<Map<string, number>> {
  try {
    const rows = await call<{ id: string; time_limit_min: number | null }[]>('my_class_exam_limits');
    return new Map((rows ?? []).filter((r) => r.time_limit_min).map((r) => [r.id, r.time_limit_min!]));
  } catch {
    return new Map();
  }
}
export const setClassExamTime = (examId: string, minutes: number | null) => call<void>('set_class_exam_time', { p_exam: examId, p_minutes: minutes });
/** Quanto falta (ms) num simulado com tempo limite. O relógio conta desde a primeira vez que o aluno abriu, mesmo com o app fechado. */
export const examTimeLeft = (startedAt: string, limitMin: number, now = Date.now()) => Math.max(0, Date.parse(startedAt) + limitMin * 60_000 - now);
export const deleteClassExam = (examId: string) => call<void>('delete_class_exam', { p_exam: examId });

/** A nota do simulado da turma é contada no servidor. O app manda as respostas que o aluno marcou (uma
 * por questão, na ordem; o índice da alternativa ou null) e recebe de volta os acertos e o gabarito
 * (para a tela de correção). Vale a primeira entrega. */
export async function submitClassExam(examId: string, answers: (number | null)[]): Promise<{ correct: number; total: number; gabarito: (number | null)[] }> {
  const rows = await call<{ correct: number; total: number; gabarito: (number | null)[] | null }[]>('submit_class_exam', { p_exam: examId, p_answers: answers });
  const r = rows?.[0];
  return { correct: r?.correct ?? 0, total: r?.total ?? answers.length, gabarito: r?.gabarito ?? [] };
}

/**
 * Durante o simulado da turma, as questões vêm do servidor sem o gabarito. Quando o aluno entrega, o
 * servidor devolve o gabarito (o índice certo de cada questão) e esta função o preenche de volta nas
 * questões, para a tela de correção. Gabarito vazio (entrega não enviada) devolve as questões como estão.
 */
export function applyGabarito<T extends { correct: number }>(questions: T[], gabarito: (number | null)[]): T[] {
  if (!gabarito.length) return questions;
  return questions.map((q, k) => (gabarito[k] == null ? q : { ...q, correct: gabarito[k]! }));
}

/** Simulado da turma vira um simulado no aparelho do aluno, com as mesmas questões para todos. */
export function classExamToMock(e: ClassExam): EnemMockRecord {
  const questions = e.questions ?? [];
  return {
    id: `turma_${e.id}`, createdAt: nowIso(), areas: e.areas, kind: 'turma', classExamId: e.id, title: e.title,
    questions, answers: questions.map(() => null), finishedAt: null, timeMs: 0,
  };
}
export const newClassExamTitle = (n: number) => t('Simulado {n} da turma', { n });

/** Mês de cada matéria, para o painel do professor. Só é guardado no servidor se o aluno está em alguma turma. */
export async function subjectStatsForServer(repo: Repo): Promise<{ subject: string; answered: number; wrong: number }[]> {
  const r = await computeMonthlyReport(repo);
  return r.subjects.slice(0, 50).map((s) => ({ subject: s.subject.slice(0, 80), answered: s.answered, wrong: s.wrong }));
}

/** Manda as matérias do mês a cada 5 minutos (só quando mudou), se a pessoa está em alguma turma como aluno. */
export function useSubjectStatsReporter(repo: Repo, userId: string | null, enabled: boolean) {
  const last = useRef('');
  useEffect(() => {
    if (!enabled || !userId) return;
    const tick = async () => {
      try {
        const classes = await listClasses();
        if (!classes.some((c) => !c.mine)) return;
        const stats = await subjectStatsForServer(repo);
        const key = `${userId}:${JSON.stringify(stats)}`;
        if (key === last.current) return;
        await call<number>('report_subject_stats', { p_stats: stats });
        last.current = key;
      } catch {
        /* sem internet: tenta de novo depois */
      }
    };
    void tick();
    const id = setInterval(() => void tick(), 300_000);
    return () => clearInterval(id);
  }, [repo, userId, enabled]);
}
