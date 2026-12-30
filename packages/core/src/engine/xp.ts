import type { DateOnly, Level5, XpReason } from '../domain/types';
import { addDaysKey } from '../util/dates';

/**
 * XP rewards learning, not time spent or mechanical repetition:
 * - answering correctly a question already solved in the last 24h gives nothing;
 * - the biggest rewards come from crossing mastery thresholds and defeating bosses.
 */
export const XP = {
  correctBase: 8,
  firstTryBonus: 4,
  lessonCompleted: 20,
  lessonReplay: 3,
  reviewCompleted: 15,
  bossDefeated: 100,
  mockExamPerQuestion: 3,
  dailyGoal: 30,
  masteryGain: 25,
} as const;

export interface AnswerXpInput {
  correct: boolean;
  difficulty: Level5;
  firstTry: boolean;
  hintsUsed: number;
  /** Already answered correctly within the last 24h. */
  recentlySolved: boolean;
}

export function xpForAnswer(i: AnswerXpInput): { amount: number; reason: XpReason }[] {
  if (!i.correct || i.recentlySolved) return [];
  const diffFactor = 0.6 + 0.2 * i.difficulty; // 0.8 .. 1.6
  const hintFactor = i.hintsUsed > 0 ? 0.5 : 1;
  const out: { amount: number; reason: XpReason }[] = [
    { amount: Math.round(XP.correctBase * diffFactor * hintFactor), reason: 'correct_answer' },
  ];
  if (i.firstTry && i.hintsUsed === 0) out.push({ amount: XP.firstTryBonus, reason: 'first_try_bonus' });
  return out;
}

/**
 * Meta de XP do dia, mostrada no anel do Início. Não existe uma meta de XP própria: ela sai da
 * meta de minutos do aluno (30 min → 100 XP, um ritmo de estudo com lição e exercícios) e fica
 * entre 50 e 300 XP, arredondada de 10 em 10.
 */
export function dailyXpGoal(dailyGoalMinutes: number): number {
  const raw = Math.round(((dailyGoalMinutes || 30) * 10) / 3 / 10) * 10;
  return Math.max(50, Math.min(300, raw));
}

/** Total XP needed to reach `level` (level 1 starts at 0). */
export function xpForLevel(level: number): number {
  return 50 * (level - 1) * level;
}

export function levelFromXp(xp: number): { level: number; current: number; next: number; progress: number } {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  const current = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, current, next, progress: (xp - current) / (next - current) };
}

/**
 * Current streak: consecutive days (ending today, or yesterday if today is not done yet)
 * where the daily goal was met. `goalDays` is the set of days with the goal met.
 * Days the student marked as not-a-study-day (rest days) do not break the streak.
 */
export function computeStreak(goalDays: Set<DateOnly>, today: DateOnly, restWeekdays: Set<number> = new Set()): number {
  let streak = 0;
  let day = goalDays.has(today) ? today : addDaysKey(today, -1);
  for (let guard = 0; guard < 3650; guard++) {
    if (goalDays.has(day)) streak++;
    else if (!restWeekdays.has(new Date(day + 'T12:00:00').getDay())) break;
    day = addDaysKey(day, -1);
  }
  return streak;
}

/** Dias seguidos sem estudar que a ofensiva aguenta antes de zerar (no 3º dia sem estudo ela zera). */
export const FIRE_GRACE_DAYS = 3;

/**
 * Ofensiva (foguinho): quantos dias de estudo seguidos, tolerando até 2 dias sem estudar no meio.
 * No 3º dia seguido sem estudo, zera. Dias de descanso não contam como falta.
 * `missed` = dias seguidos sem estudo até hoje (0 se estudou hoje); `daysLeft` = quantos dias
 * ainda pode ficar sem estudar antes de perder.
 */
export function computeFireStreak(studyDays: Set<DateOnly>, today: DateOnly, restWeekdays: Set<number> = new Set()): { count: number; missed: number; daysLeft: number } {
  const isRest = (d: DateOnly) => restWeekdays.has(new Date(d + 'T12:00:00').getDay());
  let count = 0;
  let gap = 0;
  let missedNow = 0;
  let seenStudy = false;
  let day = today;
  for (let guard = 0; guard < 3650; guard++) {
    if (studyDays.has(day)) {
      count++;
      gap = 0;
      seenStudy = true;
    } else if (!isRest(day)) {
      if (day === today) { day = addDaysKey(day, -1); continue; } // hoje ainda dá tempo
      gap++;
      if (!seenStudy) missedNow = gap;
      if (gap >= FIRE_GRACE_DAYS) break;
    }
    day = addDaysKey(day, -1);
  }
  if (!seenStudy || missedNow >= FIRE_GRACE_DAYS) return { count: 0, missed: missedNow, daysLeft: FIRE_GRACE_DAYS };
  // Sem estudo hoje: hoje também conta como falta se o dia acabar assim.
  const todayMissing = !studyDays.has(today) && !isRest(today);
  const missed = missedNow + (todayMissing ? 1 : 0);
  return { count, missed: studyDays.has(today) ? 0 : missedNow, daysLeft: Math.max(0, FIRE_GRACE_DAYS - missed) };
}
