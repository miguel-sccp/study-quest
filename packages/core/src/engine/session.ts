import type { ConceptState, GradeResult, Question } from '../domain/types';

/**
 * Adaptive practice session (pure state machine, no I/O).
 *
 * - Difficulty follows performance (two correct in a row → harder; an error → easier).
 * - After an error the same concept comes back later, preferably through a *different*
 *   question (same variant group or same concept), never immediately the same item.
 * - Weak concepts are prioritized.
 */
export interface SessionOptions {
  /** Number of questions to complete (before retries). */
  goal?: number;
  /** Extra questions allowed for retries. */
  maxRetries?: number;
  /** Seed for deterministic shuffling in tests. */
  seed?: number;
}

export interface SessionEntry {
  questionId: string;
  correct: boolean;
  score: number;
  retry: boolean;
}

export interface PracticeSnapshot {
  ids: string[];
  entries: SessionEntry[];
  retryQueue: { key: string; failedQuestionId: string; notBefore: number }[];
  target: number;
  current: { id: string; retry: boolean } | null;
}

export class PracticeSession {
  readonly goal: number;
  readonly maxRetries: number;
  private readonly asked = new Set<string>();
  private readonly entries: SessionEntry[] = [];
  /** Concepts (or question ids when a question has no concept) waiting for a second chance. */
  private retryQueue: { key: string; failedQuestionId: string; notBefore: number }[] = [];
  private targetDifficulty: number;
  private current: { id: string; retry: boolean } | null = null;
  private rand: () => number;

  constructor(
    private readonly pool: Question[],
    private readonly concepts: Map<string, ConceptState> = new Map(),
    opts: SessionOptions = {},
  ) {
    this.goal = Math.min(opts.goal ?? 8, pool.length);
    this.maxRetries = opts.maxRetries ?? 4;
    this.rand = mulberry32(opts.seed ?? Date.now());
    const avgMastery = avg(pool.flatMap((q) => q.conceptIds.map((c) => concepts.get(c)?.mastery ?? 0)));
    this.targetDifficulty = 1.5 + avgMastery * 3; // novices start easy
  }

  get history(): readonly SessionEntry[] {
    return this.entries;
  }

  get done(): boolean {
    const firsts = this.entries.filter((e) => !e.retry).length;
    const retries = this.entries.length - firsts;
    if (firsts < this.goal && this.hasFresh()) return false;
    if (this.retryQueue.length && retries < this.maxRetries && this.findRetry(true)) return false;
    return true;
  }

  /** Score of the session: first answers count fully, successful retries recover half the point. */
  get score(): number {
    const firsts = this.entries.filter((e) => !e.retry);
    if (!firsts.length) return 0;
    let total = firsts.reduce((s, e) => s + e.score, 0);
    const recovered = this.entries.filter((e) => e.retry && e.correct).length;
    const missed = firsts.filter((e) => !e.correct).length;
    total += 0.5 * Math.min(recovered, missed);
    return Math.min(1, total / firsts.length);
  }

  next(): Question | null {
    if (this.done) return null;
    const firsts = this.entries.filter((e) => !e.retry).length;
    const freshLeft = firsts < this.goal && this.hasFresh();
    const retry = this.findRetry(!freshLeft);
    if (retry && (retry.dueNow || !freshLeft)) {
      this.current = { id: retry.q.id, retry: true };
      return retry.q;
    }
    if (freshLeft) {
      const q = this.pickFresh();
      this.current = { id: q.id, retry: false };
      return q;
    }
    return null;
  }

  /** Onde a sessão parou, para continuar depois de sair ou recarregar a página. */
  snapshot(): PracticeSnapshot {
    return { ids: this.pool.map((q) => q.id), entries: [...this.entries], retryQueue: [...this.retryQueue], target: this.targetDifficulty, current: this.current };
  }

  /** Volta ao ponto guardado. Falso (e nada muda) se as questões não são mais as mesmas. */
  restore(s: PracticeSnapshot): Question | null {
    if (!s?.current || !Array.isArray(s.ids) || !Array.isArray(s.entries)) return null;
    const mine = new Set(this.pool.map((q) => q.id));
    if (s.ids.length !== mine.size || s.ids.some((id) => !mine.has(id))) return null;
    const q = this.pool.find((x) => x.id === s.current!.id);
    if (!q) return null;
    this.entries.length = 0;
    this.asked.clear();
    for (const e of s.entries) {
      this.entries.push(e);
      this.asked.add(e.questionId);
    }
    this.retryQueue = [...(s.retryQueue ?? [])];
    this.targetDifficulty = s.target;
    this.current = s.current;
    return q;
  }

  /**
   * Troca uma questão do conjunto pela versão nova com o mesmo id (ex.: questão reportada que a IA refez).
   * Atualiza a própria lista recebida no construtor, para quem a guardou ver a questão nova.
   */
  replace(q: Question): boolean {
    const i = this.pool.findIndex((x) => x.id === q.id);
    if (i < 0) return false;
    this.pool[i] = q;
    return true;
  }

  record(q: Question, result: GradeResult): void {
    const retry = this.current?.id === q.id ? this.current.retry : false;
    this.current = null;
    this.entries.push({ questionId: q.id, correct: result.correct, score: result.score, retry });
    this.asked.add(q.id);
    if (retry) this.retryQueue = this.retryQueue.filter((r) => !this.retryMatches(r.key, q));
    if (!result.correct) {
      const keys = q.conceptIds.length ? q.conceptIds : [`q:${q.id}`];
      for (const key of keys)
        if (!this.retryQueue.some((r) => r.key === key))
          this.retryQueue.push({ key, failedQuestionId: q.id, notBefore: this.entries.length + 2 });
      this.targetDifficulty = Math.max(1, this.targetDifficulty - 1);
    } else {
      const last2 = this.entries.slice(-2);
      if (last2.length === 2 && last2.every((e) => e.correct)) this.targetDifficulty = Math.min(5, this.targetDifficulty + 0.75);
    }
  }

  private hasFresh(): boolean {
    return this.pool.some((q) => !this.asked.has(q.id));
  }

  private pickFresh(): Question {
    const fresh = this.pool.filter((q) => !this.asked.has(q.id));
    const scored = fresh.map((q) => {
      const weakness = q.conceptIds.length ? avg(q.conceptIds.map((c) => 1 - (this.concepts.get(c)?.mastery ?? 0))) : 0.5;
      const diffGap = Math.abs(q.difficulty - this.targetDifficulty);
      // Prefer questions on concepts not yet seen in this session (variety).
      const seenConcept = q.conceptIds.some((c) => this.pool.some((o) => this.asked.has(o.id) && o.conceptIds.includes(c)));
      // A concept just missed waits for its spaced retry instead of coming back immediately.
      const waitingRetry = this.retryQueue.some((r) => this.retryMatches(r.key, q));
      return { q, s: diffGap * 1.0 - weakness * 0.8 + (seenConcept ? 0.6 : 0) + (waitingRetry ? 3 : 0) + this.rand() * 0.3 };
    });
    scored.sort((a, b) => a.s - b.s);
    return scored[0]!.q;
  }

  private findRetry(ignoreSpacing: boolean): { q: Question; dueNow: boolean } | null {
    for (const r of this.retryQueue) {
      const dueNow = this.entries.length >= r.notBefore;
      if (!dueNow && !ignoreSpacing) continue;
      // Different question for the same concept / variant group first.
      const failed = this.pool.find((q) => q.id === r.failedQuestionId);
      const alternatives = this.pool.filter(
        (q) => q.id !== r.failedQuestionId && this.retryMatches(r.key, q) && !this.answeredCorrectly(q.id),
      );
      const sameGroup = alternatives.filter((q) => failed?.variantGroup && q.variantGroup === failed.variantGroup);
      const fresh = (sameGroup.length ? sameGroup : alternatives).filter((q) => !this.asked.has(q.id));
      const pick = fresh[0] ?? alternatives[0] ?? (dueNow || ignoreSpacing ? failed : undefined);
      if (pick) return { q: pick, dueNow };
    }
    return null;
  }

  private retryMatches(key: string, q: Question): boolean {
    return key.startsWith('q:') ? q.id === key.slice(2) : q.conceptIds.includes(key);
  }

  private answeredCorrectly(id: string): boolean {
    return this.entries.some((e) => e.questionId === id && e.correct);
  }
}

function avg(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
