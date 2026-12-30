import { cloud, cloudError } from './cloud';
import { fmtNum, t, tk } from './i18n';

/**
 * Plano Professor (0.2.3): atividades com nota por bimestre, boletim, banco de aulas, ranking da turma,
 * relatório por aluno, mapa de calor, redações da turma, empenho e alertas de quem sumiu.
 * O servidor confere tudo (só o dono da turma com o plano Professor cria ou vê o boletim).
 */

export type ActivityKind = 'tarefa' | 'trabalho' | 'prova' | 'simulado' | 'redacao' | 'trilha' | 'aula' | 'outro';
/** Rótulos marcados com tk(): na tela, t(k.label). O id é o que vai para o servidor. */
export const ACTIVITY_KINDS: { id: ActivityKind; label: string }[] = [
  { id: 'tarefa', label: tk('Tarefa') },
  { id: 'trabalho', label: tk('Trabalho') },
  { id: 'prova', label: tk('Prova') },
  { id: 'simulado', label: tk('Simulado') },
  { id: 'redacao', label: tk('Redação') },
  { id: 'trilha', label: tk('Trilha') },
  { id: 'aula', label: tk('Aula') },
  { id: 'outro', label: tk('Outro') },
];
export const kindLabel = (k: ActivityKind) => {
  const found = ACTIVITY_KINDS.find((x) => x.id === k);
  return found ? t(found.label) : t('Atividade');
};
export const TERMS = [1, 2, 3, 4] as const;
export const termLabel = (term: number) => t('{n}º bimestre', { n: term });

export type Engagement = 'empenhado' | 'nao_empenhado' | 'sem_opiniao';
/** Marcados com tk(): na tela, t(ENGAGEMENT_LABEL[k]). */
export const ENGAGEMENT_LABEL: Record<Engagement, string> = { empenhado: tk('Empenhado'), nao_empenhado: tk('Não empenhado'), sem_opiniao: tk('Sem opinião') };

/** O que aparece para o aluno antes de entrar numa turma (marcado com tk(); na tela, t(TEACHER_SEES)). */
export const TEACHER_SEES_PLUS = tk(
  'O professor vê seu nome, seu XP de cada semana nas últimas 8 semanas, quando você estudou pela última vez, as matérias em que você mais erra no mês nas trilhas da turma, suas notas nos simulados e atividades da turma, as redações e os arquivos que você entregar e uma marcação de empenho que ele mesmo faz. Se ele ligar o ranking da turma, os colegas veem seu nome e seu XP da semana. Suas notas só você e o professor veem.',
);

export interface Activity {
  id: string; title: string; kind: ActivityKind; description: string; due: string | null; points: number | null; term: number;
  examId: string | null; trackId: string | null; essayTheme: string | null; createdAt: string;
  doneCount: number | null; myDoneAt: string | null; myGrade: number | null; myFeedback: string | null; myEssay: boolean | null;
}
export interface ClassLesson { id: string; subject: string; title: string; url: string; position: number }
export interface RankRow { userId: string; name: string; weekXp: number; me: boolean }
export interface ClassBoard {
  isOwner: boolean; teacherPlan: boolean; gradesEnabled: boolean; rankingEnabled: boolean; members: number;
  activities: Activity[]; lessons: ClassLesson[]; ranking: RankRow[] | null;
}
export interface GradeCell { userId: string; name: string; activityId: string; doneAt: string | null; grade: number | null; feedback: string | null; essay: string | null; essayAi: unknown }
export interface HeatCell { userId: string; name: string; subject: string; answered: number; wrong: number }
export interface StudentReport {
  name: string; lastSeen: string | null;
  weeks: { week: string; xp: number }[];
  subjects: { subject: string; answered: number; wrong: number }[];
  exams: { title: string; correct: number | null; total: number | null }[];
  activities: { title: string; kind: ActivityKind; term: number; points: number | null; due: string | null; done: boolean; grade: number | null }[];
}
export interface MyActivity { id: string; classId: string; className: string; title: string; kind: ActivityKind; due: string | null; createdAt: string; done: boolean }

const ERRORS: [RegExp, string][] = [
  [/professor_plan/, tk('Isso faz parte do plano Professor.')],
  [/not_owner/, tk('Só o professor da turma pode fazer isso.')],
  [/not_member/, tk('Você não está nessa turma.')],
  [/grade_range/, tk('A nota precisa ficar entre 0 e o valor da atividade.')],
  [/essay_short/, tk('A redação está curta demais.')],
  [/already_graded/, tk('O professor já deu nota nessa redação.')],
  [/bad_url/, tk('Cole um link que comece com https://')],
  [/too_many_activities/, tk('A turma chegou ao limite de 500 atividades.')],
  [/too_many_lessons/, tk('A turma chegou ao limite de 300 aulas.')],
  [/free_off/, tk('O teste grátis do plano Professor acabou. Veja os planos no site.')],
];
export function teacherError(e: unknown): Error {
  const msg = String((e as { message?: string })?.message ?? e);
  for (const [re, text] of ERRORS) if (re.test(msg)) return new Error(t(text));
  return cloudError(e);
}
async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await cloud().rpc(fn, args);
  if (error) throw teacherError(error);
  return data as T;
}
const num = (v: unknown) => (v == null ? null : Number(v));

type RawActivity = Record<string, unknown>;
export function parseBoard(raw: Record<string, unknown>): ClassBoard {
  const acts = (raw.activities as RawActivity[] | null) ?? [];
  return {
    isOwner: !!raw.is_owner, teacherPlan: !!raw.teacher_plan, gradesEnabled: !!raw.grades_enabled, rankingEnabled: !!raw.ranking_enabled,
    members: Number(raw.members ?? 0),
    activities: acts.map((a) => ({
      id: String(a.id), title: String(a.title), kind: a.kind as ActivityKind, description: String(a.description ?? ''), due: (a.due as string) ?? null,
      points: num(a.points), term: Number(a.term), examId: (a.exam_id as string) ?? null, trackId: (a.track_id as string) ?? null, essayTheme: (a.essay_theme as string) ?? null,
      createdAt: String(a.created_at), doneCount: num(a.done_count), myDoneAt: (a.my_done_at as string) ?? null, myGrade: num(a.my_grade),
      myFeedback: (a.my_feedback as string) ?? null, myEssay: a.my_essay == null ? null : !!a.my_essay,
    })),
    lessons: ((raw.lessons as Record<string, unknown>[] | null) ?? []).map((l) => ({ id: String(l.id), subject: String(l.subject ?? ''), title: String(l.title), url: String(l.url), position: Number(l.position ?? 0) })),
    ranking: raw.ranking == null ? null : (raw.ranking as Record<string, unknown>[]).map((r) => ({ userId: String(r.user_id), name: String(r.name), weekXp: Number(r.week_xp ?? 0), me: !!r.me })),
  };
}

export const classBoard = async (classId: string) => parseBoard(await call<Record<string, unknown>>('class_board', { p_class: classId }));
export const setClassSettings = (classId: string, grades: boolean, ranking: boolean) => call<void>('set_class_settings', { p_class: classId, p_grades: grades, p_ranking: ranking });

export interface ActivityInput { id?: string | null; classId: string; title: string; kind: ActivityKind; description: string; due: string | null; points: number | null; term: number | null; examId?: string | null; essayTheme?: string | null; trackId?: string | null }
export const saveActivity = (a: ActivityInput) =>
  call<string>('save_class_activity', {
    p_id: a.id ?? null, p_class: a.classId, p_title: a.title, p_kind: a.kind, p_description: a.description, p_due: a.due,
    p_points: a.points, p_term: a.term, p_exam: a.examId ?? null, p_essay_theme: a.essayTheme ?? null, p_track: a.trackId ?? null,
  });
export const deleteActivity = (id: string) => call<void>('delete_class_activity', { p_id: id });
export const setGrade = (activityId: string, userId: string, grade: number | null, feedback: string | null) =>
  call<void>('set_activity_grade', { p_activity: activityId, p_user: userId, p_grade: grade, p_feedback: feedback });
export const markDone = (activityId: string, done: boolean) => call<void>('mark_activity_done', { p_activity: activityId, p_done: done });
export const submitEssay = (activityId: string, essay: string, ai: unknown) => call<void>('submit_activity_essay', { p_activity: activityId, p_essay: essay, p_ai: ai ?? null });
export const saveLesson = (l: { id?: string | null; classId: string; subject: string; title: string; url: string; position?: number | null }) =>
  call<string>('save_class_lesson', { p_id: l.id ?? null, p_class: l.classId, p_subject: l.subject, p_title: l.title, p_url: l.url, p_position: l.position ?? null });
export const deleteLesson = (id: string) => call<void>('delete_class_lesson', { p_id: id });
export const setEngagement = (classId: string, userId: string, value: Engagement) => call<void>('set_student_engagement', { p_class: classId, p_user: userId, p_value: value });

export async function classEngagement(classId: string): Promise<Map<string, Engagement>> {
  const rows = await call<{ user_id: string; value: Engagement }[]>('class_engagement_for', { p_class: classId });
  return new Map((rows ?? []).map((r) => [r.user_id, r.value]));
}
export async function gradebook(classId: string): Promise<GradeCell[]> {
  const rows = await call<{ user_id: string; name: string; activity_id: string; done_at: string | null; grade: number | null; feedback: string | null; essay: string | null; essay_ai: unknown }[]>('class_gradebook', { p_class: classId });
  return (rows ?? []).map((r) => ({ userId: r.user_id, name: r.name, activityId: r.activity_id, doneAt: r.done_at, grade: num(r.grade), feedback: r.feedback, essay: r.essay, essayAi: r.essay_ai }));
}
export async function heatmap(classId: string): Promise<HeatCell[]> {
  const rows = await call<{ user_id: string; name: string; subject: string; answered: number; wrong: number }[]>('class_heatmap', { p_class: classId });
  return (rows ?? []).map((r) => ({ userId: r.user_id, name: r.name, subject: r.subject, answered: Number(r.answered), wrong: Number(r.wrong) }));
}
export async function studentReport(classId: string, userId: string): Promise<StudentReport> {
  const r = await call<Record<string, unknown>>('class_student_report', { p_class: classId, p_user: userId });
  return {
    name: r.name != null ? String(r.name) : t('Aluno'), lastSeen: (r.last_seen as string) ?? null,
    weeks: ((r.weeks as { week: string; xp: number }[]) ?? []).map((w) => ({ week: w.week, xp: Number(w.xp) })),
    subjects: ((r.subjects as { subject: string; answered: number; wrong: number }[]) ?? []).map((s) => ({ subject: s.subject, answered: Number(s.answered), wrong: Number(s.wrong) })),
    exams: ((r.exams as { title: string; correct: number | null; total: number | null }[]) ?? []),
    activities: ((r.activities as StudentReport['activities']) ?? []).map((a) => ({ ...a, points: num(a.points), grade: num(a.grade) })),
  };
}
export async function myActivities(): Promise<MyActivity[]> {
  const rows = await call<{ id: string; class_id: string; class_name: string; title: string; kind: ActivityKind; due: string | null; created_at: string; done: boolean }[]>('my_class_activities');
  return (rows ?? []).map((r) => ({ id: r.id, classId: r.class_id, className: r.class_name, title: r.title, kind: r.kind, due: r.due, createdAt: r.created_at, done: r.done }));
}
export async function claimFreeTeacher(): Promise<{ plan: string; until: string }> {
  const rows = await call<{ plan: string; until: string }[]>('claim_free_teacher');
  const row = rows?.[0];
  if (!row) throw new Error(t('Não foi possível ativar o plano Professor.'));
  return row;
}
export async function teacherOffer(): Promise<{ free: boolean; days: number }> {
  const { data, error } = await cloud().from('teacher_config').select('free_enabled, free_days').maybeSingle();
  const row = data as { free_enabled: boolean; free_days: number } | null;
  return !error && row ? { free: row.free_enabled, days: row.free_days } : { free: false, days: 0 };
}

// ── Lógica pura (testada) ────────────────────────────────────────────────────

/** Bimestre padrão pela data (igual ao servidor): fev-abr 1º, mai-jul 2º, ago-set 3º, out-jan 4º. */
export function termOf(isoDate: string): number {
  const m = Number(isoDate.slice(5, 7));
  if (m >= 2 && m <= 4) return 1;
  if (m >= 5 && m <= 7) return 2;
  if (m >= 8 && m <= 9) return 3;
  return 4;
}

export interface TermTotal { term: number; got: number; max: number; graded: number }
/** Soma por bimestre: só entra no "valia" o que já tem nota, para a média não cair por atividade ainda sem nota. */
export function totalsByTerm(acts: { term: number; points: number | null }[], gradeOf: (index: number) => number | null): TermTotal[] {
  const out = new Map<number, TermTotal>();
  acts.forEach((a, i) => {
    if (a.points == null) return;
    const tot = out.get(a.term) ?? { term: a.term, got: 0, max: 0, graded: 0 };
    const g = gradeOf(i);
    if (g != null) {
      tot.got += g;
      tot.max += a.points;
      tot.graded += 1;
    }
    out.set(a.term, tot);
  });
  return [...out.values()].sort((a, b) => a.term - b.term).map((x) => ({ ...x, got: Math.round(x.got * 100) / 100 }));
}

export const fmtPts = (v: number) => fmtNum(v, { maximumFractionDigits: 2 });

/** Alunos que sumiram: não estudam há `days` dias ou mais (ou nunca estudaram). */
export function inactiveStudents<T extends { lastSeen: string | null }>(members: T[], days = 7, now = Date.now()): T[] {
  return members.filter((m) => !m.lastSeen || now - Date.parse(m.lastSeen) >= days * 86_400_000);
}

/** Planilha do boletim (CSV com ; e BOM, abre direto no Excel/Google Planilhas em português). */
export function gradebookCsv(acts: { id: string; title: string; term: number; points: number | null; kind: ActivityKind }[], cells: GradeCell[]): string {
  const graded = acts.filter((a) => a.points != null);
  const students = [...new Map(cells.map((c) => [c.userId, c.name])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
  const terms = [...new Set(graded.map((a) => a.term))].sort();
  const esc = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const n = (v: number | null) => (v == null ? '' : String(v).replace('.', ','));
  const head = [t('Aluno'), ...graded.map((a) => `${termLabel(a.term)} - ${kindLabel(a.kind)}: ${a.title} (${n(a.points)})`), ...terms.map((term) => t('Total {bimestre}', { bimestre: termLabel(term) }))];
  const rows = students.map(([id, name]) => {
    const grades = graded.map((a) => cells.find((c) => c.userId === id && c.activityId === a.id)?.grade ?? null);
    const totals = terms.map((term) => {
      const vals = graded.map((a, i) => (a.term === term ? grades[i] : null)).filter((g): g is number => g != null);
      return vals.length ? Math.round(vals.reduce((s, g) => s + g, 0) * 100) / 100 : null;
    });
    return [esc(name), ...grades.map(n), ...totals.map(n)].join(';');
  });
  return '\uFEFF' + [head.map(esc).join(';'), ...rows].join('\r\n');
}

/** Cor da célula do mapa de calor (0 = acerta tudo, 1 = erra tudo). */
export function heatLevel(answered: number, wrong: number): 0 | 1 | 2 | 3 | null {
  if (!answered) return null;
  const p = wrong / answered;
  return p < 0.2 ? 0 : p < 0.4 ? 1 : p < 0.6 ? 2 : 3;
}

/** Tarefas do aluno que pedem atenção no Início: não feitas, com prazo até daqui a 7 dias ou novas (3 dias). */
export function pendingActivities(list: MyActivity[], now = new Date()): MyActivity[] {
  const today = now.toISOString().slice(0, 10);
  const in7 = new Date(now.getTime() + 7 * 86_400_000).toISOString().slice(0, 10);
  return list
    .filter((a) => !a.done && a.kind !== 'aula' && ((a.due && a.due >= today && a.due <= in7) || (!a.due && now.getTime() - Date.parse(a.createdAt) < 3 * 86_400_000)))
    .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'));
}

/** Aceita "8", "8,5", "8.5"; vazio = sem nota. */
export function parseGrade(input: string): number | null | 'invalid' {
  const s = input.trim().replace(',', '.');
  if (!s) return null;
  const v = Number(s);
  return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : 'invalid';
}

/** Agrupa as aulas por matéria, na ordem: cada matéria vira uma trilha de aulas. */
export function lessonTracks(lessons: ClassLesson[]): { subject: string; lessons: ClassLesson[] }[] {
  const out = new Map<string, ClassLesson[]>();
  for (const l of [...lessons].sort((a, b) => a.position - b.position)) {
    const k = l.subject.trim() || t('Geral');
    out.set(k, [...(out.get(k) ?? []), l]);
  }
  return [...out.entries()].map(([subject, ls]) => ({ subject, lessons: ls }));
}

/** Para as notificações: suas notas lançadas nas turmas (função my_class_grades, migração 20261227000000). */
export async function myGrades(): Promise<{ activityId: string; title: string; className: string; grade: number; points: number | null }[]> {
  const rows = await call<{ activity_id: string; title: string; class_name: string; grade: number; points: number | null }[]>('my_class_grades');
  return (rows ?? []).map((r) => ({ activityId: r.activity_id, title: r.title, className: r.class_name, grade: Number(r.grade), points: r.points == null ? null : Number(r.points) }));
}

/**
 * Como o aluno faz cada atividade dentro do app:
 * questões da turma (prova ou simulado com questões), trilha da turma, redação, aula (só assistir) ou entrega escrita (o resto).
 */
export function activityMode(a: Pick<Activity, 'kind' | 'examId' | 'trackId'>): 'questoes' | 'trilha' | 'redacao' | 'aula' | 'entrega' {
  if (a.examId) return 'questoes';
  if (a.kind === 'trilha' && a.trackId) return 'trilha';
  if (a.kind === 'redacao') return 'redacao';
  if (a.kind === 'aula') return 'aula';
  return 'entrega';
}
