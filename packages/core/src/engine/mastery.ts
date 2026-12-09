import type { ConceptState, QuestionType } from '../domain/types';

/**
 * Concept mastery via Bayesian Knowledge Tracing (BKT).
 *
 * The key idea for "familiarity ≠ mastery": the probability of a *guess* depends on the
 * question format and on whether the student has already seen (and solved) that same
 * question. A correct answer to a familiar multiple-choice item is weak evidence; a correct
 * answer to a new, typed item is strong evidence.
 */

export const MASTERY_TARGETS = {
  /** Recognizes the content. */
  familiar: 0.6,
  /** Solves typical exercises. */
  proficient: 0.8,
  /** Solves new problems reliably. */
  mastery: 0.95,
} as const;
export type MasteryTarget = keyof typeof MASTERY_TARGETS;

const P_INIT = 0.15;
const P_SLIP = 0.1;
const P_LEARN = 0.12;

const GUESS_BY_TYPE: Record<QuestionType, number> = {
  true_false: 0.5,
  multiple_choice: 0.25,
  find_error: 0.25,
  matching: 0.15,
  ordering: 0.1,
  fill_blank: 0.08,
  short_answer: 0.05,
  numeric: 0.03,
  essay: 0.1,
};

export interface Evidence {
  questionType: QuestionType;
  /** 0..1 */
  score: number;
  /** The student already answered this exact question correctly before. */
  familiarItem: boolean;
  hintsUsed: number;
  /** Number of options for multiple choice (affects guess probability). */
  optionCount?: number;
}

export function guessProbability(e: Evidence): number {
  let g = GUESS_BY_TYPE[e.questionType];
  if (e.questionType === 'multiple_choice' && e.optionCount && e.optionCount > 1) g = 1 / e.optionCount;
  // Remembering the answer of a seen item looks like knowledge but is not.
  if (e.familiarItem) g = Math.max(g, 0.65);
  // Each hint makes a correct answer less informative.
  g = Math.min(0.9, g + 0.15 * e.hintsUsed);
  return g;
}

/** Posterior mastery after observing one answer. Partial scores are treated as fractional evidence. */
export function updateMastery(prior: number, e: Evidence): number {
  const g = guessProbability(e);
  const s = P_SLIP;
  const pc = prior * (1 - s) + (1 - prior) * g; // P(correct)
  const postCorrect = (prior * (1 - s)) / pc;
  const postWrong = (prior * s) / (prior * s + (1 - prior) * (1 - g));
  const score = Math.min(1, Math.max(0, e.score));
  const posterior = score * postCorrect + (1 - score) * postWrong;
  // Learning transition: practicing (and reading the feedback) itself teaches.
  const learn = e.familiarItem ? P_LEARN / 3 : P_LEARN;
  const next = posterior + (1 - posterior) * learn * (score > 0 ? 1 : 0.5);
  return clamp(next, 0.001, 0.999);
}

export function initialConceptState(conceptId: string): ConceptState {
  return {
    conceptId,
    mastery: P_INIT,
    stability: 0,
    dueAt: null,
    lastReviewAt: null,
    reps: 0,
    lapses: 0,
    distinctCorrect: 0,
  };
}

/** A concept counts as reached only with enough *distinct* correct items, not one memorized item. */
export function reachedTarget(state: ConceptState, target: MasteryTarget): boolean {
  const minDistinct = target === 'familiar' ? 1 : target === 'proficient' ? 2 : 3;
  return state.mastery >= MASTERY_TARGETS[target] && state.distinctCorrect >= minDistinct;
}

export function masteryLabel(m: number): 'novo' | 'aprendendo' | 'familiar' | 'proficiente' | 'dominado' {
  if (m >= MASTERY_TARGETS.mastery) return 'dominado';
  if (m >= MASTERY_TARGETS.proficient) return 'proficiente';
  if (m >= MASTERY_TARGETS.familiar) return 'familiar';
  if (m > P_INIT + 0.02) return 'aprendendo';
  return 'novo';
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}
