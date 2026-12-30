import type {
  Answer,
  Attempt,
  ConceptState,
  GradeResult,
  ID,
  Lesson,
  LessonProgress,
  LessonProgressStatus,
  Question,
  XpEvent,
  XpReason,
} from '../domain/types';
import { isReliableQuestion } from '../ai/generate';
import { grade } from '../engine/grading';
import { initialConceptState, MASTERY_TARGETS, reachedTarget, updateMastery } from '../engine/mastery';
import { ACHIEVEMENTS, earnedAchievements, type AchievementDef, type AchievementStats } from '../engine/achievements';
import { computeLessonStatuses, PASS_SCORE, BOSS_PASS_SCORE, type UnitView } from '../engine/progression';
import { isDue, reviewPriority, scheduleReview } from '../engine/srs';
import { computeFireStreak, computeStreak, levelFromXp, XP, xpForAnswer } from '../engine/xp';
import type { Repo, TrackTree } from '../storage/repo';
import { addDaysKey, localDayKey, studiedDays } from '../util/dates';
import { newId, nowIso } from '../util/id';

export interface AnswerOutcome {
  result: GradeResult;
  xpGained: number;
  masteryChanges: { conceptId: ID; before: number; after: number }[];
  /** Concepts that crossed the "proficient" threshold with this answer. */
  newlyProficient: ID[];
}

export interface TrackView {
  tree: TrackTree;
  units: UnitView[];
  statuses: Map<ID, LessonProgressStatus>;
  progress: Map<ID, LessonProgress>;
  concepts: Map<ID, ConceptState>;
}

/**
 * Application service: everything that happens when the student studies.
 * 100% local — no AI or network is used here.
 */
export class StudyService {
  constructor(
    private readonly repo: Repo,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async answer(
    q: Question,
    answer: Answer,
    ctx: { context: Attempt['context']; sessionId: ID | null; timeMs: number; hintsUsed: number; firstTry: boolean },
  ): Promise<AnswerOutcome> {
    const now = this.clock();
    const result = grade(q, answer);
    if (result.needsReview) return { result, xpGained: 0, masteryChanges: [], newlyProficient: [] };

    const previous = await this.repo.getAttemptsForQuestions([q.id]);
    const familiarItem = previous.some((a) => a.correct);
    const dayAgo = new Date(now.getTime() - 86_400_000).toISOString();
    const recentlySolved = previous.some((a) => a.correct && a.createdAt >= dayAgo);

    const states = await this.repo.getConceptStates(q.conceptIds);
    const changed: ConceptState[] = [];
    const masteryChanges: AnswerOutcome['masteryChanges'] = [];
    const newlyProficient: ID[] = [];
    // Distinct-correct counts a question only the first time it is solved.
    const firstCorrectOfItem = result.correct && !familiarItem;
    for (const cid of q.conceptIds) {
      const before = states.get(cid) ?? initialConceptState(cid);
      const mastery = updateMastery(before.mastery, {
        questionType: q.type,
        score: result.score,
        familiarItem,
        hintsUsed: ctx.hintsUsed,
        optionCount: q.type === 'multiple_choice' ? q.options.length : undefined,
      });
      let next: ConceptState = {
        ...before,
        mastery,
        distinctCorrect: before.distinctCorrect + (firstCorrectOfItem ? 1 : 0),
      };
      next = scheduleReview(next, { score: result.score, hintsUsed: ctx.hintsUsed, at: now });
      changed.push(next);
      masteryChanges.push({ conceptId: cid, before: before.mastery, after: mastery });
      if (before.mastery < MASTERY_TARGETS.proficient && mastery >= MASTERY_TARGETS.proficient && next.distinctCorrect >= 2)
        newlyProficient.push(cid);
    }

    const xp: XpEvent[] = xpForAnswer({
      correct: result.correct,
      difficulty: q.difficulty,
      firstTry: ctx.firstTry,
      hintsUsed: ctx.hintsUsed,
      recentlySolved,
    }).map((e) => this.xpEvent(e.amount, e.reason, q.id, now));
    for (const cid of newlyProficient) xp.push(this.xpEvent(XP.masteryGain, 'mastery_gain', cid, now));

    const attempt: Attempt = {
      id: newId('att_'),
      questionId: q.id,
      sessionId: ctx.sessionId,
      context: ctx.context,
      answer,
      correct: result.correct,
      score: result.score,
      timeMs: Math.round(ctx.timeMs),
      hintsUsed: ctx.hintsUsed,
      createdAt: now.toISOString(),
    };
    await this.repo.saveAnswerOutcome({ attempt, conceptStates: changed, xp });
    return { result, xpGained: xp.reduce((s, e) => s + e.amount, 0), masteryChanges, newlyProficient };
  }

  /** Records the end of a lesson / practice / boss with its session score. */
  async completeLesson(lesson: Lesson, score: number): Promise<{ passed: boolean; xpGained: number; progress: LessonProgress }> {
    const now = this.clock();
    const prev = await this.repo.getOneLessonProgress(lesson.id);
    const threshold = lesson.kind === 'boss' ? BOSS_PASS_SCORE : PASS_SCORE;
    const passed = score >= threshold;
    const progress: LessonProgress = {
      lessonId: lesson.id,
      status: passed || prev?.status === 'completed' ? 'completed' : 'available',
      bestScore: Math.max(prev?.bestScore ?? 0, score),
      attempts: (prev?.attempts ?? 0) + 1,
      completedAt: prev?.completedAt ?? (passed ? now.toISOString() : null),
    };
    const xp: XpEvent[] = [];
    if (passed) {
      const firstTime = prev?.status !== 'completed';
      if (lesson.kind === 'boss') {
        if (firstTime) xp.push(this.xpEvent(XP.bossDefeated, 'boss_defeated', lesson.id, now));
      } else if (lesson.kind === 'review') {
        xp.push(this.xpEvent(XP.reviewCompleted, 'review_completed', lesson.id, now));
      } else {
        xp.push(this.xpEvent(firstTime ? XP.lessonCompleted : XP.lessonReplay, 'lesson_completed', lesson.id, now));
      }
    }
    await this.repo.saveLessonProgress(progress, xp);
    return { passed, xpGained: xp.reduce((s, e) => s + e.amount, 0), progress };
  }

  /** Lessons with no questions (pure reading) are completed by reading them. */
  async completeReading(lesson: Lesson): Promise<{ xpGained: number }> {
    const r = await this.completeLesson(lesson, 1);
    return { xpGained: r.xpGained };
  }

  async trackView(trackId: ID): Promise<TrackView | null> {
    const tree = await this.repo.getTrackTree(trackId);
    if (!tree) return null;
    const units: UnitView[] = tree.units.map((unit) => ({ unit, lessons: tree.lessons.filter((l) => l.unitId === unit.id) }));
    const progress = await this.repo.getLessonProgress(trackId);
    const concepts = await this.repo.getTrackConceptStates(trackId);
    const statuses = computeLessonStatuses(units, progress, concepts);
    return { tree, units, statuses, progress, concepts };
  }

  /**
   * Revisão dos erros: questões cuja última tentativa foi errada voltam depois de alguns dias
   * (1, 2, 4 e no máximo 7 dias, crescendo a cada erro), até a pessoa acertar.
   */
  async mistakesQueue(opts: { limit?: number } = {}): Promise<{ questions: Question[]; due: number; waiting: number }> {
    const now = this.clock().getTime();
    const rows = await this.repo.db.select<{ question_id: string; correct: number; created_at: string }>(
      `SELECT question_id, correct, created_at FROM attempt ORDER BY created_at`,
    );
    const byQ = new Map<string, { last: { correct: boolean; at: string }; wrongs: number }>();
    for (const r of rows) {
      const cur = byQ.get(r.question_id) ?? { last: { correct: false, at: '' }, wrongs: 0 };
      const ok = Number(r.correct) === 1;
      cur.wrongs = ok ? 0 : cur.wrongs + 1;
      cur.last = { correct: ok, at: String(r.created_at) };
      byQ.set(r.question_id, cur);
    }
    const dueIds: string[] = [];
    let waiting = 0;
    for (const [id, v] of byQ) {
      if (v.last.correct) continue;
      if (now - Date.parse(v.last.at) >= mistakeDelayDays(v.wrongs) * 86_400_000) dueIds.push(id);
      else waiting++;
    }
    const questions = (await this.repo.getQuestions(dueIds.slice(0, opts.limit ?? 12))).filter((q) => q.type !== 'essay' && isReliableQuestion(q));
    return { questions, due: dueIds.length, waiting };
  }

  /**
   * Review queue: questions for due concepts, choosing items the student has *not*
   * recently seen so that reviews test understanding, not memory of a specific item.
   */
  async reviewQueue(opts: { trackId?: ID; limit?: number } = {}): Promise<{ questions: Question[]; dueConcepts: number }> {
    const now = this.clock();
    const states = opts.trackId ? await this.repo.getTrackConceptStates(opts.trackId) : await this.repo.getConceptStates();
    const due = [...states.values()].filter((s) => isDue(s, now)).sort((a, b) => reviewPriority(b, now) - reviewPriority(a, now));
    if (!due.length) return { questions: [], dueConcepts: 0 };
    const dueIds = new Set(due.map((d) => d.conceptId));
    const units = await this.repo.db.select<{ unit_id: string }>(
      `SELECT DISTINCT unit_id FROM concept WHERE id IN (${[...dueIds].map(() => '?').join(',')})`,
      [...dueIds],
    );
    const pool = (await this.repo.getQuestionsForUnits(units.map((u) => u.unit_id))).filter(
      (q) => q.type !== 'essay' && isReliableQuestion(q) && q.conceptIds.some((c) => dueIds.has(c)),
    );
    const attempts = await this.repo.getAttemptsForQuestions(pool.map((q) => q.id));
    const lastSeen = new Map<string, string>();
    for (const a of attempts) lastSeen.set(a.questionId, a.createdAt);
    const limit = opts.limit ?? 10;
    const chosen: Question[] = [];
    const covered = new Set<string>();
    for (const c of due) {
      if (chosen.length >= limit) break;
      if (covered.has(c.conceptId)) continue;
      const candidates = pool
        .filter((q) => q.conceptIds.includes(c.conceptId) && !chosen.includes(q))
        .sort((a, b) => (lastSeen.get(a.id) ?? '').localeCompare(lastSeen.get(b.id) ?? ''));
      const q = candidates[0];
      if (q) {
        chosen.push(q);
        q.conceptIds.forEach((id) => covered.add(id));
      }
    }
    return { questions: chosen, dueConcepts: due.length };
  }

  async stats(dailyGoalMinutes: number, restWeekdays: number[] = []) {
    const now = this.clock();
    const today = localDayKey(now);
    const xpTotal = await this.repo.totalXp();
    const level = levelFromXp(xpTotal);
    const since = new Date(now.getTime() - 400 * 86_400_000).toISOString();
    const sessions = await this.repo.sessionsSince(since);
    const minutesByDay = new Map<string, number>();
    for (const s of sessions) {
      const k = localDayKey(new Date(s.startedAt));
      minutesByDay.set(k, (minutesByDay.get(k) ?? 0) + s.activeMs / 60_000);
    }
    const goalDays = new Set([...minutesByDay].filter(([, m]) => m >= dailyGoalMinutes).map(([d]) => d));
    const streak = computeStreak(goalDays, today, new Set(restWeekdays));
    const studyDays = studiedDays(minutesByDay);
    const fire = computeFireStreak(studyDays, today, new Set(restWeekdays));
    const monthPrefix = today.slice(0, 7);
    const minutesMonth = Math.round([...minutesByDay].filter(([d]) => d.startsWith(monthPrefix)).reduce((a, [, m]) => a + m, 0));
    const xpToday = (await this.repo.xpSince(startOfLocalDay(now).toISOString())).reduce((s, e) => s + e.amount, 0);
    const last7 = Array.from({ length: 7 }, (_, i) => {
      const d = addDaysKey(today, i - 6);
      return { date: d, minutes: Math.round(minutesByDay.get(d) ?? 0) };
    });
    return {
      xpTotal,
      level,
      streak,
      fire,
      minutesMonth,
      xpToday,
      minutesToday: Math.round(minutesByDay.get(today) ?? 0),
      dailyGoalMinutes,
      goalMetToday: goalDays.has(today),
      last7,
      minutesByDay,
    };
  }

  async achievementStats(dailyGoalMinutes: number, restWeekdays: number[] = []): Promise<AchievementStats> {
    const count = async (sql: string) => Number((await this.repo.db.select<{ n: number }>(sql))[0]?.n ?? 0);
    const incomplete = `SELECT 1 FROM lesson l LEFT JOIN lesson_progress p ON p.lesson_id = l.id WHERE (p.status IS NULL OR p.status != 'completed')`;
    const states = [...(await this.repo.getConceptStates()).values()];
    const proficient = states.filter((s) => reachedTarget(s, 'proficient'));
    const mocks = await this.repo.listMockExams();
    return {
      lessonsCompleted: await count(`SELECT count(*) AS n FROM lesson_progress p JOIN lesson l ON l.id = p.lesson_id WHERE p.status = 'completed' AND l.kind != 'boss'`),
      bossesDefeated: await count(`SELECT count(*) AS n FROM lesson_progress p JOIN lesson l ON l.id = p.lesson_id WHERE p.status = 'completed' AND l.kind = 'boss'`),
      unitsCleared: await count(`SELECT count(*) AS n FROM unit u WHERE EXISTS (SELECT 1 FROM lesson WHERE unit_id = u.id) AND NOT EXISTS (${incomplete} AND l.unit_id = u.id)`),
      tracksCompleted: await count(
        `SELECT count(*) AS n FROM track t WHERE EXISTS (SELECT 1 FROM lesson l JOIN unit u ON u.id = l.unit_id WHERE u.track_id = t.id)
         AND NOT EXISTS (${incomplete} AND l.unit_id IN (SELECT id FROM unit WHERE track_id = t.id))`,
      ),
      proficientConcepts: proficient.length,
      recoveredConcepts: proficient.filter((s) => s.lapses > 0).length,
      reviewsCorrect: await count(`SELECT count(*) AS n FROM attempt WHERE context = 'review' AND correct = 1`),
      mockTargetsHit: mocks.filter((m) => {
        const r = m.result as { score?: number } | null;
        const c = m.config as { targetPct?: number } | null;
        return r?.score != null && c?.targetPct != null && r.score * 100 >= c.targetPct;
      }).length,
      streak: (await this.stats(dailyGoalMinutes, restWeekdays)).streak,
    };
  }

  /** Unlocks achievements reached since the last check; returns the new ones. */
  async checkAchievements(dailyGoalMinutes: number, restWeekdays: number[] = []): Promise<AchievementDef[]> {
    const earned = earnedAchievements(await this.achievementStats(dailyGoalMinutes, restWeekdays));
    const have = new Set((await this.repo.listAchievements()).map((a) => a.key));
    const fresh: AchievementDef[] = [];
    for (const key of earned) {
      if (have.has(key)) continue;
      if (await this.repo.unlockAchievement(key)) fresh.push(ACHIEVEMENTS.find((a) => a.key === key)!);
    }
    return fresh;
  }

  /** Awards the daily-goal bonus once per day. */
  async checkDailyGoal(dailyGoalMinutes: number): Promise<number> {
    const now = this.clock();
    const today = localDayKey(now);
    if (await this.repo.hasXpEvent('daily_goal', today)) return 0;
    const sessions = await this.repo.sessionsSince(startOfLocalDay(now).toISOString());
    const minutes = sessions.reduce((s, x) => s + x.activeMs, 0) / 60_000;
    if (minutes < dailyGoalMinutes) return 0;
    await this.repo.addXp([this.xpEvent(XP.dailyGoal, 'daily_goal', today, now)]);
    return XP.dailyGoal;
  }

  private xpEvent(amount: number, reason: XpReason, refId: ID | null, at: Date): XpEvent {
    return { id: newId('xp_'), amount, reason, refId, createdAt: at.toISOString() };
  }
}

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Dias até uma questão errada voltar: 1, 2, 4 e no máximo 7 (cresce a cada erro seguido). */
export function mistakeDelayDays(wrongsInARow: number): number {
  return Math.min(7, 2 ** Math.max(0, wrongsInARow - 1));
}
