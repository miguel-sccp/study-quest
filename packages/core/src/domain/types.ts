/**
 * Domain model of Study Quest.
 *
 * Hierarchy: Subject (disciplina) → Track (trilha) → Unit (unidade) → Lesson (etapa/lição)
 *            → Question. Concepts are the knowledge components whose mastery is tracked.
 */

import type { Figure } from './figure';

export type ID = string;
/** ISO-8601 timestamp (UTC). */
export type Timestamp = string;
/** Calendar date, `YYYY-MM-DD`, in the student's local time. */
export type DateOnly = string;

/** Where a piece of content came from inside an imported material. */
export interface SourceRef {
  materialId: ID;
  /** 1-based page / slide number, when known. */
  page?: number;
  /** Short literal excerpt that anchors the reference. */
  excerpt?: string;
}

export type ContentOrigin = 'material' | 'ai' | 'manual' | 'builtin' | 'heuristic';

export interface Subject {
  id: ID;
  name: string;
  color: string;
  /** Reserved for future teacher programs; `null` = personal. */
  programId: ID | null;
  createdAt: Timestamp;
}

export type MaterialStatus = 'imported' | 'structured' | 'failed';

export interface MaterialWarning {
  code:
    | 'low_text'
    | 'ocr_used'
    | 'ocr_low_confidence'
    | 'unreadable_page'
    | 'unsupported_element'
    | 'ambiguous_structure'
    | 'truncated';
  message: string;
  page?: number;
}

export interface Material {
  id: ID;
  subjectId: ID;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  pageCount: number;
  status: MaterialStatus;
  warnings: MaterialWarning[];
  importedAt: Timestamp;
}

export interface MaterialPage {
  materialId: ID;
  page: number;
  text: string;
  /** 0..1 confidence (1 for native text, OCR confidence otherwise). */
  confidence: number;
}

export type TrackStatus = 'draft' | 'active' | 'archived';

export interface Track {
  id: ID;
  subjectId: ID;
  materialId: ID | null;
  title: string;
  description: string;
  status: TrackStatus;
  origin: ContentOrigin;
  createdAt: Timestamp;
}

/** 1 (very easy) .. 5 (very hard). */
export type Level5 = 1 | 2 | 3 | 4 | 5;

export interface Unit {
  id: ID;
  trackId: ID;
  ord: number;
  title: string;
  summary: string;
  difficulty: Level5;
  /** Pedagogical importance / weight in assessments. */
  importance: Level5;
  /** Estimated minutes of first-pass study for an average learner (lessons + practice). */
  estMinutes: number;
  /** Units that should be mastered first. */
  prerequisiteIds: ID[];
  sourceRefs: SourceRef[];
}

export interface Concept {
  id: ID;
  trackId: ID;
  unitId: ID;
  name: string;
  definition: string;
  kind: 'concept' | 'definition' | 'formula' | 'procedure' | 'fact';
  sourceRefs: SourceRef[];
}

export type LessonKind = 'lesson' | 'practice' | 'review' | 'boss';

export interface LessonSection {
  kind:
    | 'intro'
    | 'explanation'
    | 'example'
    | 'analogy'
    | 'curiosity'
    | 'tip'
    | 'common_mistake'
    | 'summary'
    | 'source_text'
    /** A formula shown large, with what each symbol means. */
    | 'formula'
    /** A solved example revealed one step at a time. */
    | 'worked_example'
    /** A quick multiple-choice question in the middle of the lesson (no XP, instant feedback). */
    | 'check';
  title?: string;
  /** Markdown with `$…$` / `$$…$$` math. Never raw HTML. */
  body: string;
  /** formula: LaTeX without `$` delimiters. */
  formula?: string;
  /** formula: meaning of each symbol (symbol in LaTeX). */
  variables?: { symbol: string; meaning: string }[];
  /** worked_example: the solution steps, Markdown each. */
  steps?: string[];
  /** check: the quick question. */
  check?: { prompt: string; options: string[]; correct: number; explanation?: string };
  /** True when the content is not in the material (external complement). */
  external?: boolean;
  sourceRefs?: SourceRef[];
}

export type LessonStatus = 'needs_content' | 'ready';

export interface Lesson {
  id: ID;
  unitId: ID;
  ord: number;
  kind: LessonKind;
  title: string;
  sections: LessonSection[];
  conceptIds: ID[];
  estMinutes: number;
  status: LessonStatus;
  origin: ContentOrigin;
}

// ── Questions ────────────────────────────────────────────────────────────────

export type QuestionType =
  | 'multiple_choice'
  | 'true_false'
  | 'fill_blank'
  | 'short_answer'
  | 'numeric'
  | 'ordering'
  | 'matching'
  | 'find_error'
  | 'essay';

export interface QuestionBase {
  id: ID;
  /** Lesson where it is practiced, if any (boss/exams draw from the whole unit). */
  lessonId: ID | null;
  unitId: ID;
  conceptIds: ID[];
  difficulty: Level5;
  /** Markdown statement (may contain math). */
  prompt: string;
  /** Optional context (text to interpret, real-world scenario…). */
  context?: string;
  /** Imagem desenhada pelo app a partir destes dados (ver domain/figure.ts). */
  figure?: Figure;
  /** Explanation shown after answering. */
  explanation: string;
  /** Hints revealed progressively. */
  hints: string[];
  /** Questions in the same group assess the same idea in different forms. */
  variantGroup: string | null;
  sourceRefs: SourceRef[];
  origin: ContentOrigin;
  validated: boolean;
}

export interface MultipleChoiceQ extends QuestionBase {
  type: 'multiple_choice';
  options: { id: string; text: string; feedback?: string }[];
  correctOptionIds: string[];
}
export interface TrueFalseQ extends QuestionBase {
  type: 'true_false';
  answer: boolean;
}
export interface FillBlankQ extends QuestionBase {
  type: 'fill_blank';
  /** Text with blanks written as `{{0}}`, `{{1}}`… */
  template: string;
  /** Accepted answers per blank. */
  blanks: { accepted: string[] }[];
  caseSensitive?: boolean;
}
export interface ShortAnswerQ extends QuestionBase {
  type: 'short_answer';
  accepted: string[];
  /** Keywords that must appear (for answers that admit paraphrase). */
  requiredKeywords?: string[];
  caseSensitive?: boolean;
}
export interface NumericQ extends QuestionBase {
  type: 'numeric';
  answer: number;
  /** Absolute tolerance. */
  tolerance?: number;
  /** Relative tolerance (0.01 = 1%). */
  relTolerance?: number;
  unit?: string;
  /** Worked solution (markdown). */
  solution?: string;
}
export interface OrderingQ extends QuestionBase {
  type: 'ordering';
  /** Items in the correct order. */
  items: { id: string; text: string }[];
  /**
   * Por que a ordem é única: 'time' = do mais antigo ao mais novo, 'size' = do menor ao maior (conferido
   * pelos números que a IA manda junto). Questão da IA sem isso é antiga e pode não ter ordem certa.
   */
  orderBy?: 'time' | 'size';
}
export interface MatchingQ extends QuestionBase {
  type: 'matching';
  pairs: { left: string; right: string }[];
}
export interface FindErrorQ extends QuestionBase {
  type: 'find_error';
  /** Steps of a worked resolution, one of which is wrong. */
  steps: string[];
  wrongStepIndex: number;
  correction: string;
}
export interface EssayQ extends QuestionBase {
  type: 'essay';
  /** Model answer and rubric points; graded by self-assessment or AI. */
  modelAnswer: string;
  rubric: string[];
}

export type Question =
  | MultipleChoiceQ
  | TrueFalseQ
  | FillBlankQ
  | ShortAnswerQ
  | NumericQ
  | OrderingQ
  | MatchingQ
  | FindErrorQ
  | EssayQ;

export type Answer =
  | { type: 'multiple_choice'; optionIds: string[] }
  | { type: 'true_false'; value: boolean }
  | { type: 'fill_blank'; values: string[] }
  | { type: 'short_answer'; text: string }
  | { type: 'numeric'; text: string }
  | { type: 'ordering'; itemIds: string[] }
  | { type: 'matching'; rightForLeft: string[] }
  | { type: 'find_error'; stepIndex: number }
  | { type: 'essay'; text: string; selfScore?: number };

export interface GradeResult {
  correct: boolean;
  /** 0..1 partial credit. */
  score: number;
  /** Short human-readable feedback specific to the answer given. */
  feedback: string[];
  /**
   * O mesmo aviso sem entregar a resposta, para mostrar enquanto o aluno ainda pode tentar de novo.
   * Sem valor = `feedback` já não conta a resposta.
   */
  retryFeedback?: string[];
  /** Essay answers without a score need self-assessment or AI grading. */
  needsReview?: boolean;
}

export interface Attempt {
  id: ID;
  questionId: ID;
  sessionId: ID | null;
  context: 'lesson' | 'review' | 'boss' | 'mock_exam' | 'placement';
  answer: Answer;
  correct: boolean;
  score: number;
  timeMs: number;
  hintsUsed: number;
  createdAt: Timestamp;
}

// ── Learner state ────────────────────────────────────────────────────────────

export interface ConceptState {
  conceptId: ID;
  /** Estimated probability of mastery 0..1. */
  mastery: number;
  /** Spaced repetition memory stability, in days. */
  stability: number;
  /** Next review date (ISO timestamp). */
  dueAt: Timestamp | null;
  lastReviewAt: Timestamp | null;
  reps: number;
  lapses: number;
  /** Distinct questions answered correctly (guards against memorizing one item). */
  distinctCorrect: number;
}

export type LessonProgressStatus = 'locked' | 'available' | 'completed';

export interface LessonProgress {
  lessonId: ID;
  status: LessonProgressStatus;
  bestScore: number;
  attempts: number;
  completedAt: Timestamp | null;
}

export interface XpEvent {
  id: ID;
  amount: number;
  reason: XpReason;
  refId: ID | null;
  createdAt: Timestamp;
}

export type XpReason =
  | 'lesson_completed'
  | 'correct_answer'
  | 'first_try_bonus'
  | 'review_completed'
  | 'boss_defeated'
  | 'mock_exam'
  | 'daily_goal'
  | 'streak_bonus'
  | 'mastery_gain';

export interface StudySession {
  id: ID;
  trackId: ID | null;
  lessonId: ID | null;
  startedAt: Timestamp;
  endedAt: Timestamp | null;
  /** Time with real interaction (idle time is not counted). */
  activeMs: number;
}
