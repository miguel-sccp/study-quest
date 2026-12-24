import {
  buildStudyPlan,
  forecastCompletion,
  localDayKey,
  newId,
  nowIso,
  unitMastery,
  type DateOnly,
  type PlanConfig,
  type PlanItem,
  type PlanUnitInput,
  type Repo,
  type StoredPlan,
  type StudyPlan,
  type StudyService,
} from '@sq/core';
import { t } from './i18n';

export interface PlanGoal {
  /** What the student said they want, for display ("Prova em 7 dias"). */
  kind: 'deadline' | 'duration' | 'exam';
  label: string;
}

export interface PlanSettings extends PlanConfig {
  goal: PlanGoal;
  examId?: string | null;
}

export interface PlanBundle {
  stored: StoredPlan;
  settings: PlanSettings;
  plan: StudyPlan;
  done: Map<string, string>;
}

/** Builds planner input from the current state of a track (progress + mastery). */
export async function planInputsForTrack(study: StudyService, trackId: string): Promise<PlanUnitInput[]> {
  const view = await study.trackView(trackId);
  if (!view) throw new Error(t('Trilha não encontrada'));
  return view.units.map((uv) => {
    const completed = uv.lessons.filter((l) => view.progress.get(l.id)?.status === 'completed').map((l) => l.id);
    const boss = uv.lessons.find((l) => l.kind === 'boss');
    const mastery = unitMastery(uv, view.concepts);
    const hasConcepts = uv.lessons.some((l) => l.conceptIds.length);
    const studiedAll = uv.lessons.filter((l) => l.kind !== 'boss').every((l) => completed.includes(l.id));
    return {
      id: uv.unit.id,
      title: uv.unit.title,
      ord: uv.unit.ord,
      difficulty: uv.unit.difficulty,
      importance: uv.unit.importance,
      prerequisiteIds: uv.unit.prerequisiteIds,
      lessons: uv.lessons.map((l) => ({ id: l.id, kind: l.kind, title: l.title, estMinutes: l.estMinutes })),
      mastery: hasConcepts ? mastery : completed.length / Math.max(1, uv.lessons.length),
      completedLessonIds: completed,
      bossPassed: !!boss && view.progress.get(boss.id)?.status === 'completed',
      // Studied everything but mastery is still low → needs reinforcement.
      struggling: hasConcepts && studiedAll && mastery < 0.5,
    };
  });
}

export async function createOrUpdatePlan(repo: Repo, study: StudyService, trackId: string, settings: PlanSettings, existing?: StoredPlan | null): Promise<PlanBundle> {
  const units = await planInputsForTrack(study, trackId);
  const plan = buildStudyPlan(units, settings);
  const stored: StoredPlan = {
    id: existing?.id ?? newId('pln_'),
    trackId,
    examId: settings.examId ?? null,
    config: settings,
    plan,
    status: 'active',
    createdAt: existing?.createdAt ?? nowIso(),
    updatedAt: nowIso(),
  };
  await repo.saveStudyPlan(stored);
  return { stored, settings, plan, done: await repo.planItemsDone(stored.id) };
}

/** Preview without saving (for the setup screen). */
export async function previewPlan(study: StudyService, trackId: string, settings: PlanConfig): Promise<StudyPlan> {
  return buildStudyPlan(await planInputsForTrack(study, trackId), settings);
}

/**
 * Re-plans from today keeping the student's settings: completed lessons are dropped,
 * missed days flow forward, struggling units get reinforcement.
 */
export async function replanFromToday(repo: Repo, study: StudyService, bundle: PlanBundle): Promise<PlanBundle> {
  const today = localDayKey(new Date());
  const settings: PlanSettings = { ...bundle.settings, startDate: today > bundle.settings.startDate ? today : bundle.settings.startDate };
  return createOrUpdatePlan(repo, study, bundle.stored.trackId, settings, bundle.stored);
}

export async function loadPlan(repo: Repo, trackId: string): Promise<PlanBundle | null> {
  const stored = await repo.getActivePlan(trackId);
  if (!stored || !stored.plan || !stored.config) return null;
  return { stored, settings: stored.config as PlanSettings, plan: stored.plan as StudyPlan, done: await repo.planItemsDone(stored.id) };
}

export interface PlanStatus {
  today: DateOnly;
  todayItems: (PlanItem & { done: boolean })[];
  todayMinutes: number;
  /** Items planned before today that were not done. */
  overdue: number;
  daysLeft: number;
  remainingMinutes: number;
  plannedPerDay: number;
  forecast: ReturnType<typeof forecastCompletion>;
  /** The original goal no longer fits (overdue work > slack). */
  needsReplan: boolean;
}

/** Item completion: lesson-based keys are matched by lesson completion too. */
export function isItemDone(item: PlanItem, done: Map<string, string>, completedLessons: Set<string>): boolean {
  if (done.has(item.key)) return true;
  const base = item.key.split('#')[0]!;
  if (done.has(base)) return true;
  if ((item.kind === 'learn' || item.kind === 'boss') && item.lessonId && completedLessons.has(item.lessonId)) return true;
  return false;
}

export function planStatus(b: PlanBundle, completedLessons: Set<string>, recentDailyMinutes: number[]): PlanStatus {
  const today = localDayKey(new Date());
  const day = b.plan.days.find((d) => d.date === today);
  const todayItems = (day?.items ?? []).map((i) => ({ ...i, done: isItemDone(i, b.done, completedLessons) }));
  const past = b.plan.days.filter((d) => d.date < today).flatMap((d) => d.items);
  const overdueItems = past.filter((i) => !isItemDone(i, b.done, completedLessons));
  const future = b.plan.days.filter((d) => d.date >= today).flatMap((d) => d.items);
  const remainingMinutes = [...overdueItems, ...future].filter((i) => !isItemDone(i, b.done, completedLessons)).reduce((s, i) => s + i.minutes, 0);
  const lastDay = b.plan.days.at(-1)?.date ?? today;
  const daysLeft = Math.max(0, b.plan.days.filter((d) => d.date >= today).length);
  const overdueMinutes = overdueItems.reduce((s, i) => s + i.minutes, 0);
  const slack = b.plan.days.filter((d) => d.date >= today).reduce((s, d) => s + Math.max(0, d.capacity - d.plannedMinutes), 0);
  // Spaced reviews cannot be pulled forward, so the forecast is never earlier than
  // the last scheduled day that still has pending work.
  const lastPending = b.plan.days.filter((d) => d.date >= today && d.items.some((i) => !isItemDone(i, b.done, completedLessons))).at(-1)?.date;
  const pace = forecastCompletion({ today, remainingMinutes, recentDailyMinutes, cfg: b.settings });
  const forecast = pace.date && lastPending && lastPending > pace.date ? { ...pace, date: lastPending } : pace;
  return {
    today,
    todayItems,
    todayMinutes: todayItems.reduce((s, i) => s + i.minutes, 0),
    overdue: overdueItems.length,
    daysLeft,
    remainingMinutes,
    plannedPerDay: b.settings.minutesPerDay,
    forecast,
    needsReplan: overdueMinutes > 0 && (overdueMinutes > slack * 0.8 || today > lastDay),
  };
}
