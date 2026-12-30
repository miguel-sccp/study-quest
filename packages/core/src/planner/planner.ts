import type { DateOnly, ID, LessonKind, Level5 } from '../domain/types';
import type { MasteryTarget } from '../engine/mastery';
import { addDaysKey, daysBetween, diffDays, parseDay, weekday } from '../util/dates';

/**
 * Study planner: turns goals + availability into a day-by-day schedule.
 *
 * Principles:
 * - workload is estimated from each unit's difficulty, importance and the student's level —
 *   never "pages ÷ days";
 * - new material is paced evenly so learning ends before a consolidation window
 *   (final review + mock exam) right before the deadline;
 * - spaced reviews are placed after each unit is learned;
 * - a plan never exceeds the student's daily availability; when the goal does not fit,
 *   the plan prioritizes the most important content and explains why, with alternatives.
 */

export type CurrentLevel = 'none' | 'basic' | 'intermediate' | 'advanced';
export type SessionStyle = 'short' | 'long';

export interface PlanConfig {
  startDate: DateOnly;
  /** Last day available (exam day itself is excluded when `examDate` is set). */
  endDate: DateOnly;
  /** If set, the plan aims to be ready the day before this date. */
  examDate?: DateOnly;
  minutesPerDay: number;
  /** Optional override per weekday (0=Sun…6=Sat). */
  minutesByWeekday?: Partial<Record<number, number>>;
  /** Study weekdays (0=Sun…6=Sat). */
  weekdays: number[];
  /** Specific days the student cannot study. */
  daysOff?: DateOnly[];
  sessionStyle: SessionStyle;
  currentLevel: CurrentLevel;
  target: MasteryTarget;
}

export interface PlanLessonInput {
  id: ID;
  kind: LessonKind;
  title: string;
  estMinutes: number;
}

export interface PlanUnitInput {
  id: ID;
  title: string;
  ord: number;
  difficulty: Level5;
  importance: Level5;
  prerequisiteIds: ID[];
  lessons: PlanLessonInput[];
  /** Current average mastery 0..1 (from the adaptive engine). */
  mastery: number;
  /** Lessons already completed (not scheduled again). */
  completedLessonIds?: ID[];
  /** The student is struggling here → reinforcement is scheduled. */
  struggling?: boolean;
  /** Boss already defeated. */
  bossPassed?: boolean;
}

export type PlanItemKind = 'learn' | 'practice' | 'reinforce' | 'review' | 'boss' | 'final_review' | 'mock_exam';

export interface PlanItem {
  /** Stable key across re-plans (used to mark items as done). */
  key: string;
  kind: PlanItemKind;
  unitId: ID | null;
  lessonId: ID | null;
  title: string;
  minutes: number;
  /** Set when an activity is split across days. */
  part?: { index: number; last: boolean };
}

export interface PlanDay {
  date: DateOnly;
  capacity: number;
  plannedMinutes: number;
  /** Suggested session lengths, e.g. [25, 25]. */
  sessions: number[];
  items: PlanItem[];
}

export interface PlanWeek {
  weekStart: DateOnly;
  plannedMinutes: number;
  newLessons: number;
  reviews: number;
  unitsFinished: string[];
}

export interface PlanMessage {
  code:
    | 'infeasible'
    | 'compressed'
    | 'no_study_days'
    | 'tight'
    | 'reinforcement_added'
    | 'exam_too_close'
    | 'long_sessions';
  message: string;
}

export interface PlanSuggestion {
  kind: 'more_minutes' | 'later_deadline' | 'more_weekdays' | 'lower_target';
  message: string;
  minutesPerDay?: number;
  endDate?: DateOnly;
  target?: MasteryTarget;
}

export interface StudyPlan {
  feasible: boolean;
  requiredMinutes: number;
  capacityMinutes: number;
  /** Fraction of the available time the plan uses. */
  load: number;
  studyDays: number;
  days: PlanDay[];
  weeks: PlanWeek[];
  learningEndsOn: DateOnly | null;
  readyBy: DateOnly | null;
  /** Units whose depth had to be reduced to fit. */
  compressedUnitIds: ID[];
  messages: PlanMessage[];
  suggestions: PlanSuggestion[];
}

const LEVEL_FACTOR: Record<CurrentLevel, number> = { none: 1.25, basic: 1, intermediate: 0.8, advanced: 0.6 };
const REVIEW_PASSES: Record<MasteryTarget, number> = { familiar: 1, proficient: 2, mastery: 3 };
const PRACTICE_SHARE: Record<MasteryTarget, number> = { familiar: 0.1, proficient: 0.3, mastery: 0.55 };
const REVIEW_OFFSETS = [1, 3, 7];
/** Share of the capacity left free as slack so the plan stays realistic. */
const SLACK = 0.1;

interface Task {
  item: PlanItem;
  unitIdx: number;
  earliest: DateOnly;
  /** Lower number = scheduled earlier when competing. */
  priority: number;
  splittable: boolean;
  optional: boolean;
  /** Parts already scheduled (for activities split across days). */
  parts: number;
}

export function estimateUnitWorkload(u: PlanUnitInput, cfg: Pick<PlanConfig, 'currentLevel' | 'target'>) {
  const done = new Set(u.completedLessonIds ?? []);
  const diff = 0.75 + 0.125 * u.difficulty;
  const importance = 0.7 + 0.15 * (u.importance - 1); // 0.7 .. 1.3
  const known = 1 - 0.6 * Math.min(1, Math.max(0, u.mastery));
  const factor = LEVEL_FACTOR[cfg.currentLevel] * diff * known;
  const learn = u.lessons
    .filter((l) => l.kind !== 'boss' && !done.has(l.id))
    .map((l) => ({ lesson: l, minutes: roundTo(Math.max(5, l.estMinutes * factor), 5) }));
  const learnTotal = learn.reduce((s, l) => s + l.minutes, 0);
  const allLearn = u.lessons.filter((l) => l.kind !== 'boss').reduce((s, l) => s + l.estMinutes, 0) * factor;
  const practice = roundTo(allLearn * PRACTICE_SHARE[cfg.target] * importance, 5);
  const reinforce = u.struggling ? roundTo(Math.max(10, allLearn * 0.5), 5) : 0;
  const reviewEach = roundTo(Math.max(10, allLearn * 0.15 * importance), 5);
  const reviews = REVIEW_PASSES[cfg.target];
  const boss = u.lessons.find((l) => l.kind === 'boss');
  const bossMinutes = boss && !u.bossPassed ? roundTo(Math.max(10, boss.estMinutes || allLearn * 0.2), 5) : 0;
  return { learn, learnTotal, practice, reinforce, reviewEach, reviews, bossMinutes, boss };
}

export function buildStudyPlan(units: PlanUnitInput[], cfg: PlanConfig): StudyPlan {
  const messages: PlanMessage[] = [];
  const lastDay = cfg.examDate ? addDaysKey(cfg.examDate, -1) : cfg.endDate;
  const end = lastDay < cfg.endDate ? lastDay : cfg.endDate;
  const studyDates = availableDays(cfg, end);
  const capacityOf = (d: DateOnly) => dayCapacity(cfg, d);
  const capacityMinutes = studyDates.reduce((s, d) => s + capacityOf(d), 0);

  if (!studyDates.length) {
    messages.push({
      code: cfg.examDate && diffDays(cfg.startDate, cfg.examDate) <= 0 ? 'exam_too_close' : 'no_study_days',
      message: 'Não há dias de estudo disponíveis entre o início e o prazo escolhido.',
    });
    return emptyPlan(messages, capacityMinutes);
  }

  const ordered = topoOrder(units);
  const tasks: Task[] = [];
  let learnSum = 0;
  ordered.forEach((u, ui) => {
    const w = estimateUnitWorkload(u, cfg);
    const imp = u.importance;
    w.learn.forEach(({ lesson, minutes }, li) => {
      learnSum += minutes;
      tasks.push({
        item: { key: `learn:${lesson.id}`, kind: 'learn', unitId: u.id, lessonId: lesson.id, title: lesson.title, minutes },
        unitIdx: ui,
        earliest: cfg.startDate,
        priority: ui * 100 + li,
        splittable: true,
        optional: false,
        parts: 0,
      });
    });
    if (w.reinforce) {
      tasks.push({
        item: { key: `reinforce:${u.id}`, kind: 'reinforce', unitId: u.id, lessonId: null, title: `Reforço: ${u.title}`, minutes: w.reinforce },
        unitIdx: ui,
        earliest: cfg.startDate,
        priority: ui * 100 - 1,
        splittable: true,
        optional: false,
        parts: 0,
      });
    }
    if (w.practice && !u.bossPassed) {
      tasks.push({
        item: { key: `practice:${u.id}`, kind: 'practice', unitId: u.id, lessonId: null, title: `Exercícios: ${u.title}`, minutes: w.practice },
        unitIdx: ui,
        earliest: cfg.startDate,
        priority: ui * 100 + 80,
        splittable: true,
        optional: imp <= 2,
        parts: 0,
      });
    }
    if (w.bossMinutes && w.boss) {
      tasks.push({
        item: { key: `boss:${w.boss.id}`, kind: 'boss', unitId: u.id, lessonId: w.boss.id, title: `Desafio final: ${u.title}`, minutes: w.bossMinutes },
        unitIdx: ui,
        earliest: cfg.startDate,
        priority: ui * 100 + 90,
        splittable: false,
        optional: false,
        parts: 0,
      });
    }
    for (let r = 0; r < w.reviews; r++) {
      tasks.push({
        item: { key: `review:${u.id}:${r + 1}`, kind: 'review', unitId: u.id, lessonId: null, title: `Revisão ${r + 1}: ${u.title}`, minutes: w.reviewEach },
        unitIdx: ui,
        earliest: '9999-12-31', // set once the unit is learned
        priority: -1000 + ui, // due reviews come first
        splittable: false,
        optional: r > 0 && imp <= 2,
        parts: 0,
      });
    }
  });

  // Consolidation window at the end: final review + mock exam.
  const consolidationDays = Math.min(Math.max(1, Math.round(studyDates.length * 0.15)), 4, Math.max(0, studyDates.length - 1));
  const finalMinutes = roundTo(Math.min(90, Math.max(20, learnSum * 0.12)), 5);
  const mockMinutes = roundTo(Math.min(90, Math.max(20, learnSum * 0.1)), 5);
  const learnDates = studyDates.slice(0, studyDates.length - consolidationDays);
  const consolidationDates = studyDates.slice(studyDates.length - consolidationDays);
  const finalTasks: Task[] = [];
  if (units.length) {
    finalTasks.push({
      item: { key: 'final_review', kind: 'final_review', unitId: null, lessonId: null, title: 'Revisão geral dos pontos fracos', minutes: finalMinutes },
      unitIdx: ordered.length,
      earliest: consolidationDates[0] ?? end,
      priority: 10_000,
      splittable: true,
      optional: false,
      parts: 0,
    });
    finalTasks.push({
      item: {
        key: 'mock_exam',
        kind: 'mock_exam',
        unitId: null,
        lessonId: null,
        title: cfg.examDate ? 'Simulado da prova' : 'Avaliação final',
        minutes: mockMinutes,
      },
      unitIdx: ordered.length,
      earliest: consolidationDates[0] ?? end,
      priority: 10_001,
      splittable: false,
      optional: false,
      parts: 0,
    });
  }

  const required =
    tasks.reduce((s, t) => s + t.item.minutes, 0) + finalTasks.reduce((s, t) => s + t.item.minutes, 0);
  const usable = capacityMinutes * (1 - SLACK);
  let feasible = required <= usable;

  // Compress when infeasible: drop optional depth from the least important units first.
  const compressed = new Set<ID>();
  if (!feasible) {
    let excess = required - usable;
    const candidates = tasks
      .filter((t) => t.optional || t.item.kind === 'practice' || (t.item.kind === 'review' && !t.item.key.endsWith(':1')))
      .sort((a, b) => importanceOf(ordered, a) - importanceOf(ordered, b) || b.item.minutes - a.item.minutes);
    for (const t of candidates) {
      if (excess <= 0) break;
      const cut = t.item.kind === 'practice' ? Math.min(t.item.minutes - 5, excess) : t.item.minutes;
      if (cut <= 0) continue;
      t.item.minutes -= cut;
      excess -= cut;
      if (t.item.unitId) compressed.add(t.item.unitId);
    }
    for (let i = tasks.length - 1; i >= 0; i--) if (tasks[i]!.item.minutes <= 0) tasks.splice(i, 1);
    messages.push({
      code: 'infeasible',
      message:
        `O objetivo precisa de cerca de ${fmtMin(required)}, mas há ${fmtMin(Math.round(usable))} disponíveis ` +
        `(já descontando uma folga de ${Math.round(SLACK * 100)}%). ` +
        (excess > 0
          ? 'Mesmo reduzindo revisões e exercícios extras, nem todo o conteúdo cabe no prazo.'
          : 'Para caber no prazo, reduzimos exercícios extras e revisões das unidades menos importantes.'),
    });
    if (compressed.size)
      messages.push({ code: 'compressed', message: `${compressed.size} ${compressed.size === 1 ? 'unidade' : 'unidades'} com estudo reduzido para caber no prazo.` });
  } else if (required > usable * 0.85) {
    messages.push({ code: 'tight', message: 'O plano usa quase todo o tempo disponível; perder dias pode torná-lo inviável.' });
  }
  if (units.some((u) => u.struggling))
    messages.push({
      code: 'reinforcement_added',
      message: 'Adicionamos sessões de reforço nas unidades em que você está com dificuldade.',
    });

  // ── Day-by-day scheduling ──────────────────────────────────────────────────
  const learnCapOf = (d: DateOnly) => capacityOf(d) * (1 - SLACK);
  const learnIndex = new Map(learnDates.map((d, i) => [d, i]));
  const learnCapSuffix: number[] = [];
  for (let i = learnDates.length - 1, acc = 0; i >= 0; i--) learnCapSuffix[i] = acc += learnCapOf(learnDates[i]!);

  const pending = [...tasks].sort((a, b) => a.priority - b.priority);
  const unitRemaining = new Map<number, number>();
  for (const t of pending) if (t.item.kind !== 'review') unitRemaining.set(t.unitIdx, (unitRemaining.get(t.unitIdx) ?? 0) + 1);
  const days: PlanDay[] = [];
  let learningEndsOn: DateOnly | null = null;
  const unitFinishedOn = new Map<number, DateOnly>();
  const isConsolidation = new Set(consolidationDates);

  for (const date of studyDates) {
    const cap = capacityOf(date);
    let budget = Math.floor(cap * (1 - SLACK));
    const items: PlanItem[] = [];

    // 1. Due reviews.
    for (const t of pending.filter((t) => t.item.kind === 'review' && t.earliest <= date)) {
      if (budget < t.item.minutes && items.length) break;
      take(t, t.item.minutes);
    }
    // 2. Final consolidation tasks.
    if (isConsolidation.has(date)) {
      for (const t of finalTasks) {
        if (t.item.minutes <= 0 || t.earliest > date) continue;
        // Mock exam goes on the last consolidation day unless there is only one.
        if (t.item.kind === 'mock_exam' && date !== consolidationDates.at(-1) && consolidationDates.length > 1) continue;
        const m = t.splittable ? Math.min(t.item.minutes, budget) : t.item.minutes;
        if (m <= 0 || (m > budget && items.length)) continue;
        const total = t.item.minutes;
        const split = m < total || t.parts > 0;
        if (split) t.parts++;
        items.push({
          ...t.item,
          key: split ? `${t.item.key}#${t.parts}` : t.item.key,
          minutes: m,
          ...(split ? { part: { index: t.parts, last: m >= total } } : {}),
        });
        t.item = { ...t.item, minutes: total - m };
        budget -= m;
      }
    }
    // 3. New material, in pedagogical order, paced so learning ends before the consolidation window:
    //    today's share = remaining learning × (today's capacity ÷ capacity of remaining learning days).
    //    Falling behind (e.g. many reviews) is compensated automatically on the following days.
    let newBudget = budget;
    const li = learnIndex.get(date);
    if (li !== undefined) {
      const remaining = pending.filter((t) => t.item.kind !== 'review').reduce((s, t) => s + t.item.minutes, 0);
      newBudget = Math.min(budget, roundUpTo((remaining * learnCapOf(date)) / learnCapSuffix[li]!, 5));
    }
    for (const t of pending.filter((t) => t.item.kind !== 'review')) {
      if (newBudget < 5 || budget < 5) break;
      if (t.item.minutes <= 0) continue;
      const room = Math.min(newBudget, budget);
      if (t.item.minutes <= room || (t.item.minutes <= budget && t.item.minutes - room < 10)) {
        // Whole activity (a small overshoot of the pace is better than a 5-minute leftover).
        newBudget -= t.item.minutes;
        take(t, t.item.minutes);
      } else if (t.splittable && t.item.minutes > 20 && room >= 10 && t.item.minutes - room >= 10) {
        take(t, room);
        newBudget -= room;
        break;
      } else if (!t.splittable && !items.some((i) => i.kind !== 'review') && t.item.minutes <= budget) {
        // A boss that does not fit the pace still goes alone on a day with room.
        take(t, t.item.minutes);
        newBudget = 0;
        break;
      } else break;
    }

    const plannedMinutes = items.reduce((s, i) => s + i.minutes, 0);
    days.push({ date, capacity: cap, plannedMinutes, sessions: splitSessions(plannedMinutes, cfg.sessionStyle), items });

    function take(t: Task, minutes: number) {
      const whole = minutes >= t.item.minutes;
      const split = !whole || t.parts > 0;
      if (split) t.parts++;
      items.push({
        ...t.item,
        key: split ? `${t.item.key}#${t.parts}` : t.item.key,
        minutes,
        ...(split ? { part: { index: t.parts, last: whole } } : {}),
      });
      budget -= minutes;
      if (whole) {
        pending.splice(pending.indexOf(t), 1);
        if (t.item.kind !== 'review') {
          const left = (unitRemaining.get(t.unitIdx) ?? 1) - 1;
          unitRemaining.set(t.unitIdx, left);
          if (left === 0) {
            unitFinishedOn.set(t.unitIdx, date);
            learningEndsOn = date;
            // Schedule this unit's spaced reviews.
            let n = 0;
            for (const r of pending.filter((p) => p.item.kind === 'review' && p.unitIdx === t.unitIdx)) {
              r.earliest = addDaysKey(date, REVIEW_OFFSETS[n] ?? 7 * (n + 1));
              n++;
            }
          }
        }
      } else {
        t.item = { ...t.item, minutes: t.item.minutes - minutes };
      }
    }
  }

  // Reviews that never became due before the deadline are pulled into the consolidation days.
  const leftoverReviews = pending.filter((t) => t.item.kind === 'review' && t.earliest !== '9999-12-31');
  for (const t of leftoverReviews) {
    const slot = [...days].reverse().find((d) => d.date >= t.earliest || isConsolidation.has(d.date));
    if (!slot) continue;
    const free = Math.floor(slot.capacity * (1 - SLACK)) - slot.plannedMinutes;
    if (free >= t.item.minutes) {
      slot.items.unshift(t.item);
      slot.plannedMinutes += t.item.minutes;
      slot.sessions = splitSessions(slot.plannedMinutes, cfg.sessionStyle);
      pending.splice(pending.indexOf(t), 1);
    }
  }

  const unscheduled = pending.filter((t) => t.item.kind !== 'review' || t.earliest !== '9999-12-31');
  if (unscheduled.some((t) => t.item.kind !== 'review') || finalTasks.some((t) => t.item.minutes > 0)) {
    feasible = false;
    if (!messages.some((m) => m.code === 'infeasible'))
      messages.push({ code: 'infeasible', message: 'Nem todas as atividades couberam nos dias disponíveis.' });
  }

  const suggestions = feasible ? [] : buildSuggestions(units, cfg, required, studyDates.length, end);
  const plannedTotal = days.reduce((s, d) => s + d.plannedMinutes, 0);
  const lastPlanned = [...days].reverse().find((d) => d.items.length);

  return {
    feasible,
    requiredMinutes: required,
    capacityMinutes,
    load: capacityMinutes ? plannedTotal / capacityMinutes : 0,
    studyDays: studyDates.length,
    days,
    weeks: summarizeWeeks(days, ordered, unitFinishedOn),
    learningEndsOn,
    readyBy: feasible ? (lastPlanned?.date ?? null) : null,
    compressedUnitIds: [...compressed],
    messages,
    suggestions,
  };
}

/** Alternatives that would make the original goal fit. */
function buildSuggestions(
  units: PlanUnitInput[],
  cfg: PlanConfig,
  required: number,
  studyDayCount: number,
  end: DateOnly,
): PlanSuggestion[] {
  const out: PlanSuggestion[] = [];
  const needed = required / (1 - SLACK);
  if (studyDayCount > 0) {
    const perDay = roundUpTo(needed / studyDayCount, 5);
    if (perDay <= 8 * 60)
      out.push({ kind: 'more_minutes', minutesPerDay: perDay, message: `Estudar cerca de ${fmtMin(perDay)} por dia.` });
  }
  if (!cfg.examDate) {
    let cap = 0;
    let d = cfg.startDate;
    for (let guard = 0; guard < 730 && cap < needed; guard++) {
      cap += dayCapacity(cfg, d);
      if (cap >= needed) break;
      d = addDaysKey(d, 1);
    }
    if (cap >= needed && d > end) out.push({ kind: 'later_deadline', endDate: d, message: `Estender o prazo até ${fmtDate(d)}.` });
  }
  if (cfg.weekdays.length < 7) {
    const all = { ...cfg, weekdays: [0, 1, 2, 3, 4, 5, 6] };
    const cap = availableDays(all, end).reduce((s, d) => s + dayCapacity(all, d), 0);
    if (cap >= needed) out.push({ kind: 'more_weekdays', message: 'Incluir mais dias da semana no cronograma.' });
  }
  const lower: MasteryTarget | null = cfg.target === 'mastery' ? 'proficient' : cfg.target === 'proficient' ? 'familiar' : null;
  if (lower) {
    const reqLower = units.reduce((s, u) => {
      const w = estimateUnitWorkload(u, { ...cfg, target: lower });
      return s + w.learnTotal + w.practice + w.reinforce + w.reviewEach * w.reviews + w.bossMinutes;
    }, 0);
    const studyCap = availableDays(cfg, end).reduce((s, d) => s + dayCapacity(cfg, d), 0) * (1 - SLACK);
    if (reqLower <= studyCap)
      out.push({
        kind: 'lower_target',
        target: lower,
        message: `Reduzir o objetivo para "${lower === 'proficient' ? 'resolver exercícios típicos' : 'conhecer o conteúdo'}".`,
      });
  }
  return out;
}

/**
 * Forecast of when the remaining work will be done at the student's *actual* pace.
 * It is an estimate, never a guarantee of learning.
 */
export function forecastCompletion(opts: {
  today: DateOnly;
  remainingMinutes: number;
  /** Minutes actually studied per calendar day over the recent window. */
  recentDailyMinutes: number[];
  cfg: Pick<PlanConfig, 'weekdays' | 'minutesPerDay' | 'minutesByWeekday' | 'daysOff'>;
}): { date: DateOnly | null; dailyPace: number; basedOn: 'history' | 'plan' } {
  const studied = opts.recentDailyMinutes.filter((m) => m > 0);
  const useHistory = studied.length >= 3;
  const avg = useHistory ? opts.recentDailyMinutes.reduce((s, m) => s + m, 0) / opts.recentDailyMinutes.length : 0;
  let left = opts.remainingMinutes;
  if (left <= 0) return { date: opts.today, dailyPace: avg, basedOn: useHistory ? 'history' : 'plan' };
  let d = opts.today;
  const cfg = { ...opts.cfg, startDate: opts.today, endDate: opts.today } as PlanConfig;
  // History pace is spread over calendar days (it already includes days off).
  for (let guard = 0; guard < 1095; guard++) {
    const perDay = useHistory ? avg : dayCapacity(cfg, d) * (1 - SLACK);
    left -= perDay;
    if (left <= 0) return { date: d, dailyPace: useHistory ? avg : opts.cfg.minutesPerDay, basedOn: useHistory ? 'history' : 'plan' };
    d = addDaysKey(d, 1);
  }
  return { date: null, dailyPace: avg, basedOn: useHistory ? 'history' : 'plan' };
}

// ── helpers ──────────────────────────────────────────────────────────────────

export function availableDays(cfg: PlanConfig, end: DateOnly): DateOnly[] {
  if (end < cfg.startDate) return [];
  const off = new Set(cfg.daysOff ?? []);
  const wd = new Set(cfg.weekdays);
  return daysBetween(cfg.startDate, end).filter((d) => wd.has(weekday(d)) && !off.has(d) && dayCapacity(cfg, d) > 0);
}

function dayCapacity(cfg: Pick<PlanConfig, 'minutesPerDay' | 'minutesByWeekday' | 'weekdays' | 'daysOff'>, d: DateOnly): number {
  if (cfg.daysOff?.includes(d)) return 0;
  const wd = weekday(d);
  if (!cfg.weekdays.includes(wd)) return 0;
  return Math.max(0, cfg.minutesByWeekday?.[wd] ?? cfg.minutesPerDay);
}

export function splitSessions(minutes: number, style: SessionStyle): number[] {
  if (minutes <= 0) return [];
  const ideal = style === 'short' ? 25 : 50;
  const n = Math.max(1, Math.round(minutes / ideal));
  const base = Math.floor(minutes / n / 5) * 5;
  const out = Array.from({ length: n }, () => base);
  let rest = minutes - base * n;
  for (let i = 0; rest > 0; i = (i + 1) % n) {
    const add = Math.min(5, rest);
    out[i]! += add;
    rest -= add;
  }
  return out;
}

function topoOrder(units: PlanUnitInput[]): PlanUnitInput[] {
  const byId = new Map(units.map((u) => [u.id, u]));
  const sorted = [...units].sort((a, b) => a.ord - b.ord);
  const out: PlanUnitInput[] = [];
  const state = new Map<ID, 'visiting' | 'done'>();
  const visit = (u: PlanUnitInput) => {
    const s = state.get(u.id);
    if (s === 'done' || s === 'visiting') return; // cycles are broken by ord
    state.set(u.id, 'visiting');
    for (const p of u.prerequisiteIds) {
      const pu = byId.get(p);
      if (pu) visit(pu);
    }
    state.set(u.id, 'done');
    out.push(u);
  };
  sorted.forEach(visit);
  return out;
}

function importanceOf(units: PlanUnitInput[], t: Task): number {
  return units[t.unitIdx]?.importance ?? 3;
}

function summarizeWeeks(days: PlanDay[], units: PlanUnitInput[], finished: Map<number, DateOnly>): PlanWeek[] {
  // Semana 1 = os 7 primeiros dias do plano (e não a semana do calendário: um plano de 2 semanas
  // começado num sábado aparecia com 3).
  const weeks = new Map<DateOnly, PlanWeek>();
  const first = days[0]?.date;
  const startOf = (date: DateOnly) => addDaysKey(first!, Math.floor(diffDays(first!, date) / 7) * 7);
  for (const d of days) {
    const start = startOf(d.date);
    const w = weeks.get(start) ?? { weekStart: start, plannedMinutes: 0, newLessons: 0, reviews: 0, unitsFinished: [] };
    w.plannedMinutes += d.plannedMinutes;
    w.newLessons += d.items.filter((i) => i.kind === 'learn' && (!i.part || i.part.last)).length;
    w.reviews += d.items.filter((i) => i.kind === 'review').length;
    weeks.set(start, w);
  }
  for (const [ui, date] of finished) {
    const u = units[ui];
    if (u && first) weeks.get(startOf(date))?.unitsFinished.push(u.title);
  }
  return [...weeks.values()].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
}

function emptyPlan(messages: PlanMessage[], capacityMinutes: number): StudyPlan {
  return {
    feasible: false,
    requiredMinutes: 0,
    capacityMinutes,
    load: 0,
    studyDays: 0,
    days: [],
    weeks: [],
    learningEndsOn: null,
    readyBy: null,
    compressedUnitIds: [],
    messages,
    suggestions: [],
  };
}

function roundTo(x: number, step: number): number {
  return Math.max(0, Math.round(x / step) * step);
}
function roundUpTo(x: number, step: number): number {
  return Math.ceil(x / step) * step;
}

export function fmtMin(m: number): string {
  const h = Math.floor(m / 60);
  const r = Math.round(m % 60);
  if (!h) return `${r} min`;
  return r ? `${h}h${String(r).padStart(2, '0')}` : `${h}h`;
}

function fmtDate(d: DateOnly): string {
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}
