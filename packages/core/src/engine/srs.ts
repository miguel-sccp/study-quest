import type { ConceptState } from '../domain/types';
import { localDayKey } from '../util/dates';

/**
 * Spaced repetition at the concept level, using the FSRS forgetting curve
 * R(t) = (1 + t / (9·S))⁻¹, where S (stability, in days) is the interval at which
 * recall probability drops to 90%. Reviews are scheduled when R reaches the desired retention.
 */

const DAY_MS = 86_400_000;
export const DEFAULT_RETENTION = 0.9;

export function retrievability(stabilityDays: number, elapsedDays: number): number {
  if (stabilityDays <= 0) return 0;
  return 1 / (1 + Math.max(0, elapsedDays) / (9 * stabilityDays));
}

/** Interval (days) after which recall probability falls to `retention`. */
export function intervalFor(stabilityDays: number, retention = DEFAULT_RETENTION): number {
  return 9 * stabilityDays * (1 / retention - 1);
}

export interface ReviewOutcome {
  /** 0..1 */
  score: number;
  hintsUsed: number;
  at: Date;
}

/**
 * Updates stability and due date. Only the first review of a concept per calendar day
 * counts for scheduling (cramming the same day does not inflate the interval).
 */
export function scheduleReview(
  state: ConceptState,
  outcome: ReviewOutcome,
  retention = DEFAULT_RETENTION,
): ConceptState {
  const at = outcome.at;
  const last = state.lastReviewAt ? new Date(state.lastReviewAt) : null;
  if (last && sameLocalDay(last, at) && state.stability > 0) {
    // Same-day repetition: a failure still shortens the next review, a success changes nothing.
    if (outcome.score < 0.5 && state.dueAt && new Date(state.dueAt) > addDays(at, 1)) {
      return { ...state, dueAt: addDays(at, 1).toISOString() };
    }
    return state;
  }

  const success = outcome.score >= 0.6;
  let stability: number;
  let lapses = state.lapses;

  if (state.stability <= 0) {
    // First contact.
    stability = success ? (outcome.hintsUsed > 0 ? 0.6 : 1.2) : 0.3;
  } else if (success) {
    const elapsed = last ? (at.getTime() - last.getTime()) / DAY_MS : 0;
    const r = retrievability(state.stability, elapsed);
    // Harder (later) successful recalls strengthen memory more; early reviews gain little.
    const earliness = Math.min(1, elapsed / Math.max(0.5, state.stability));
    const quality = outcome.score * (outcome.hintsUsed > 0 ? 0.6 : 1);
    const growth = 1 + (0.8 + 4 * (1 - r)) * quality * (0.35 + 0.65 * earliness);
    stability = state.stability * growth;
  } else {
    lapses += 1;
    stability = Math.max(0.3, state.stability * 0.35);
  }
  stability = Math.min(stability, 365);

  const due = addDays(at, Math.max(intervalFor(stability, retention), 0.5));
  return {
    ...state,
    stability,
    lapses,
    reps: state.reps + 1,
    lastReviewAt: at.toISOString(),
    dueAt: due.toISOString(),
  };
}

export function isDue(state: ConceptState, now: Date): boolean {
  return !!state.dueAt && new Date(state.dueAt).getTime() <= now.getTime();
}

/** Priority for review queues: overdue + weak concepts first. */
export function reviewPriority(state: ConceptState, now: Date): number {
  if (!state.lastReviewAt) return 0;
  const elapsed = (now.getTime() - new Date(state.lastReviewAt).getTime()) / DAY_MS;
  const r = retrievability(state.stability, elapsed);
  return (1 - r) * 2 + (1 - state.mastery);
}

function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * DAY_MS);
}

function sameLocalDay(a: Date, b: Date): boolean {
  return localDayKey(a) === localDayKey(b);
}
