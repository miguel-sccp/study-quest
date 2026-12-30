import type { ConceptState, Lesson, LessonProgress, LessonProgressStatus, Unit } from '../domain/types';

/**
 * Unlocking is based on demonstrated performance, not on clicks:
 * - a lesson opens when the previous one was completed with score ≥ PASS_SCORE;
 * - the boss opens when every lesson is done AND the unit's concepts reach BOSS_READY_MASTERY
 *   (or the lessons were passed with an average of BOSS_READY_SCORE: a lesson practises only part of the
 *   concepts, so a great score alone could leave the mastery average low and the boss locked for good);
 * - the next unit opens when the boss is defeated (or its prerequisites are mastered).
 */
export const PASS_SCORE = 0.7;
export const BOSS_PASS_SCORE = 0.8;
export const BOSS_READY_MASTERY = 0.6;
export const BOSS_READY_SCORE = 0.8;

export interface UnitView {
  unit: Unit;
  lessons: Lesson[];
}

export function computeLessonStatuses(
  units: UnitView[],
  progress: Map<string, LessonProgress>,
  concepts: Map<string, ConceptState>,
): Map<string, LessonProgressStatus> {
  const out = new Map<string, LessonProgressStatus>();
  const unitPassed = new Map<string, boolean>();
  const sorted = [...units].sort((a, b) => a.unit.ord - b.unit.ord);

  for (const [ui, uv] of sorted.entries()) {
    const lessons = [...uv.lessons].sort((a, b) => a.ord - b.ord);
    const boss = lessons.find((l) => l.kind === 'boss');
    const bossPassed = !!boss && (progress.get(boss.id)?.bestScore ?? 0) >= BOSS_PASS_SCORE;
    const regular = lessons.filter((l) => l.kind !== 'boss');
    const allRegularDone = regular.every((l) => progress.get(l.id)?.status === 'completed');
    unitPassed.set(uv.unit.id, bossPassed || (!boss && allRegularDone));

    const prereqs = uv.unit.prerequisiteIds.length
      ? uv.unit.prerequisiteIds
      : ui > 0
        ? [sorted[ui - 1]!.unit.id]
        : [];
    const unitOpen = prereqs.every((id) => unitPassed.get(id) ?? true);

    let prevOk = unitOpen;
    for (const l of lessons) {
      const p = progress.get(l.id);
      if (p?.status === 'completed') {
        out.set(l.id, 'completed');
        prevOk = (p.bestScore ?? 0) >= PASS_SCORE;
        continue;
      }
      if (l.kind === 'boss') {
        const hasConcepts = uv.lessons.some((x) => x.conceptIds.length > 0);
        const average = regular.length ? regular.reduce((n, x) => n + (progress.get(x.id)?.bestScore ?? 0), 0) / regular.length : 0;
        const ready =
          unitOpen && allRegularDone && (!hasConcepts || average >= BOSS_READY_SCORE || unitMastery(uv, concepts) >= BOSS_READY_MASTERY);
        out.set(l.id, ready ? 'available' : 'locked');
      } else {
        out.set(l.id, prevOk ? 'available' : 'locked');
        prevOk = false;
      }
    }
  }
  return out;
}

/** Average mastery of the concepts in a unit (0 when it has none). */
export function unitMastery(uv: UnitView, concepts: Map<string, ConceptState>): number {
  const ids = new Set(uv.lessons.flatMap((l) => l.conceptIds));
  if (!ids.size) return 0;
  let sum = 0;
  for (const id of ids) sum += concepts.get(id)?.mastery ?? 0;
  return sum / ids.size;
}
