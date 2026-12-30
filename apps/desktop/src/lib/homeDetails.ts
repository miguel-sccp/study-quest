import { FIRE_GRACE_DAYS, addDaysKey, localDayKey, parseDay, type DateOnly, type Repo, type StudySession, type XpEvent } from '@sq/core';
import { FIRE_CAT_DAYS, catLevel } from './cat';
import { tk } from './i18n';

/**
 * Contas das telinhas de detalhe do Início (tocar no card da ofensiva, do XP, dos minutos ou do gatinho).
 * Tudo aqui é puro e testado em homeDetails.test.ts; quem busca os dados no banco é `loadTodayDetail`.
 */

/** Maior ofensiva já feita, com a mesma regra do foguinho: só zera no 3º dia seguido sem estudar (dias de descanso não contam). */
export function bestFireStreak(studyDays: Iterable<DateOnly>, today: DateOnly, restWeekdays: Set<number> = new Set()): number {
  const days = new Set(studyDays);
  const first = [...days].sort()[0];
  if (!first) return 0;
  const isRest = (d: DateOnly) => restWeekdays.has(parseDay(d).getDay());
  let count = 0;
  let gap = 0;
  let best = 0;
  for (let d = first, guard = 0; d <= today && guard < 4000; d = addDaysKey(d, 1), guard++) {
    if (days.has(d)) {
      count++;
      gap = 0;
      best = Math.max(best, count);
    } else if (!isRest(d) && d !== today) {
      gap++;
      if (gap >= FIRE_GRACE_DAYS) count = 0;
    }
  }
  return best;
}

/** Semanas do mês (domingo a sábado) para o calendário: `null` nos espaços antes do dia 1 e depois do último dia. */
export function monthWeeks(month: string): (DateOnly | null)[][] {
  const first = `${month}-01`;
  const start = parseDay(first).getDay();
  const cells: (DateOnly | null)[] = Array.from({ length: start }, () => null);
  for (let d = first; d.startsWith(month); d = addDaysKey(d, 1)) cells.push(d);
  while (cells.length % 7) cells.push(null);
  const weeks: (DateOnly | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** `AAAA-MM` somando `n` meses. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y!, m! - 1 + n, 1);
  return localDayKey(d).slice(0, 7);
}

/** Dias do mês com quantos minutos o aluno estudou em cada um (dias que ainda não chegaram ficam de fora). */
export function monthMinutes(minutesByDay: Map<DateOnly, number>, today: DateOnly): { date: DateOnly; minutes: number }[] {
  const month = today.slice(0, 7);
  const out: { date: DateOnly; minutes: number }[] = [];
  for (let d = `${month}-01`; d <= today; d = addDaysKey(d, 1)) out.push({ date: d, minutes: Math.round(minutesByDay.get(d) ?? 0) });
  return out;
}

/** Quantos dias ainda sobram no mês, contando hoje. */
export function daysLeftInMonth(today: DateOnly): number {
  let n = 0;
  for (let d = today; d.startsWith(today.slice(0, 7)); d = addDaysKey(d, 1)) n++;
  return n;
}

/** O que falta para a meta do mês e quanto dá por dia até o fim do mês. */
export function monthGoalPace(minutesMonth: number, goalMinutes: number, today: DateOnly): { remaining: number; perDay: number } {
  const remaining = Math.max(0, Math.round(goalMinutes - minutesMonth));
  return { remaining, perDay: remaining ? Math.ceil(remaining / daysLeftInMonth(today)) : 0 };
}

/** Cor do gatinho em palavras e quantos dias de ofensiva faltam para o gato de fogo. */
export function catProgress(fireCount: number): { level: number; color: 'off' | 'light' | 'medium' | 'strong' | 'fire'; daysToFire: number } {
  const level = catLevel(fireCount);
  const color = level <= 0 ? 'off' : level >= 1 ? 'fire' : level < 0.4 ? 'light' : level < 0.75 ? 'medium' : 'strong';
  return { level, color, daysToFire: Math.max(0, FIRE_CAT_DAYS - Math.max(0, fireCount)) };
}

export const CAT_COLOR_LABEL = {
  off: tk('Apagado'),
  light: tk('Laranja clarinho'),
  medium: tk('Laranja'),
  strong: tk('Laranja forte'),
  fire: tk('Gato de fogo'),
} as const;

/** Uma linha do detalhe: o nome (lição, trilha ou tipo de atividade) e o total. */
export interface DetailRow { key: string; label: string; value: number; }

/** De onde veio cada ganho de XP que não é de uma lição. */
export const XP_REASON_LABEL: Partial<Record<XpEvent['reason'], string>> = {
  mastery_gain: tk('Conceitos dominados'),
  daily_goal: tk('Meta do dia'),
  streak_bonus: tk('Bônus de ofensiva'),
  mock_exam: tk('Simulados'),
};
export const OTHER_QUESTIONS = tk('Outras questões');
export const OTHER_ACTIVITIES = tk('Outras atividades');

/**
 * Soma o XP por lição. `lessonOf` diz de qual lição é cada referência (lição ou questão);
 * o que não é de lição vai para uma linha com o tipo do ganho. Maior primeiro.
 */
export function groupXp(events: XpEvent[], lessonOf: Map<string, { id: string; title: string }>): DetailRow[] {
  const rows = new Map<string, DetailRow>();
  for (const e of events) {
    const lesson = e.refId ? lessonOf.get(e.refId) : undefined;
    const fallback = XP_REASON_LABEL[e.reason] ?? (e.reason === 'correct_answer' || e.reason === 'first_try_bonus' ? OTHER_QUESTIONS : OTHER_ACTIVITIES);
    const key = lesson ? `l:${lesson.id}` : `r:${fallback}`;
    const row = rows.get(key) ?? { key, label: lesson?.title ?? fallback, value: 0 };
    row.value += e.amount;
    rows.set(key, row);
  }
  return [...rows.values()].filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
}

/** Soma os minutos de hoje por lição (ou pela trilha, quando a sessão não é de uma lição). Maior primeiro. */
export function groupMinutes(sessions: StudySession[], names: { lessons: Map<string, string>; tracks: Map<string, string> }): DetailRow[] {
  const rows = new Map<string, DetailRow>();
  for (const s of sessions) {
    const lesson = s.lessonId ? names.lessons.get(s.lessonId) : undefined;
    const track = !lesson && s.trackId ? names.tracks.get(s.trackId) : undefined;
    const key = lesson ? `l:${s.lessonId}` : track ? `t:${s.trackId}` : 'outros';
    const row = rows.get(key) ?? { key, label: lesson ?? track ?? OTHER_ACTIVITIES, value: 0 };
    row.value += s.activeMs / 60_000;
    rows.set(key, row);
  }
  return [...rows.values()].map((r) => ({ ...r, value: Math.round(r.value) })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
}

/** XP e lições concluídas em cada um dos últimos 7 dias (hoje por último). */
export function xpByDay(events: XpEvent[], today: DateOnly): { date: DateOnly; xp: number; lessons: number }[] {
  const days = Array.from({ length: 7 }, (_, i) => addDaysKey(today, i - 6));
  const sum = new Map(days.map((d) => [d, { xp: 0, lessons: 0 }]));
  for (const e of events) {
    const day = sum.get(localDayKey(new Date(e.createdAt)));
    if (!day) continue;
    day.xp += e.amount;
    if (e.reason === 'lesson_completed' || e.reason === 'boss_defeated') day.lessons++;
  }
  return days.map((date) => ({ date, ...sum.get(date)! }));
}

/** Resumo da semana (últimos 7 dias, hoje por último) e comparação com os 7 dias antes dela. */
export function weekSummary(minutesByDay: Map<DateOnly, number>, today: DateOnly, dailyGoal: number) {
  const min = (d: DateOnly) => Math.round(minutesByDay.get(d) ?? 0);
  const days = Array.from({ length: 7 }, (_, i) => addDaysKey(today, i - 6)).map((date) => ({ date, minutes: min(date), met: min(date) >= dailyGoal && dailyGoal > 0 }));
  const total = days.reduce((a, d) => a + d.minutes, 0);
  const prevTotal = Array.from({ length: 7 }, (_, i) => min(addDaysKey(today, i - 13))).reduce((a, b) => a + b, 0);
  const best = days.reduce<(typeof days)[number] | null>((b, d) => (d.minutes > 0 && (!b || d.minutes > b.minutes) ? d : b), null);
  return { days, total, avg: Math.round(total / 7), prevTotal, best, goalsMet: days.filter((d) => d.met).length, studiedDays: days.filter((d) => d.minutes > 0).length };
}

const inList = (n: number) => Array.from({ length: n }, () => '?').join(',');

/** Busca no banco o que as telinhas do XP e dos minutos de hoje mostram. */
export async function loadTodayDetail(repo: Repo, now = new Date()) {
  const today = localDayKey(now);
  const weekStart = parseDay(addDaysKey(today, -6)).toISOString();
  const todayStart = parseDay(today).toISOString();
  const [weekXp, sessions] = await Promise.all([repo.xpSince(weekStart), repo.sessionsSince(todayStart)]);
  const xpToday = weekXp.filter((e) => localDayKey(new Date(e.createdAt)) === today);

  // De qual lição é cada referência do XP: a própria lição ou a lição da questão.
  const refs = [...new Set(xpToday.map((e) => e.refId).filter((r): r is string => !!r))];
  const lessonOf = new Map<string, { id: string; title: string }>();
  if (refs.length) {
    const rows = await repo.db.select<{ ref: string; id: string; title: string }>(
      `SELECT l.id AS ref, l.id AS id, l.title AS title FROM lesson l WHERE l.id IN (${inList(refs.length)})
       UNION ALL
       SELECT q.id AS ref, l.id AS id, l.title AS title FROM question q JOIN lesson l ON l.id = q.lesson_id WHERE q.id IN (${inList(refs.length)})`,
      [...refs, ...refs],
    );
    for (const r of rows) lessonOf.set(String(r.ref), { id: String(r.id), title: String(r.title) });
  }

  const lessonIds = [...new Set(sessions.map((s) => s.lessonId).filter((r): r is string => !!r))];
  const trackIds = [...new Set(sessions.map((s) => s.trackId).filter((r): r is string => !!r))];
  const lessons = new Map<string, string>();
  const tracks = new Map<string, string>();
  if (lessonIds.length) {
    for (const r of await repo.db.select<{ id: string; title: string }>(`SELECT id, title FROM lesson WHERE id IN (${inList(lessonIds.length)})`, lessonIds)) lessons.set(String(r.id), String(r.title));
  }
  if (trackIds.length) {
    for (const r of await repo.db.select<{ id: string; title: string }>(`SELECT id, title FROM track WHERE id IN (${inList(trackIds.length)})`, trackIds)) tracks.set(String(r.id), String(r.title));
  }

  return {
    xpRows: groupXp(xpToday, lessonOf),
    xpWeek: xpByDay(weekXp, today),
    minuteRows: groupMinutes(sessions.filter((s) => localDayKey(new Date(s.startedAt)) === today), { lessons, tracks }),
  };
}
