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
