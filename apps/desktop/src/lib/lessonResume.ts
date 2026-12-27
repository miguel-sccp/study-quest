import type { Answer, GradeResult, PracticeSnapshot } from '@sq/core';

/**
 * Onde o aluno parou numa lição: o passo da leitura e, na prática, a questão, as respostas e o XP mostrado.
 * Fica só neste aparelho (localStorage) por alguns dias. O progresso de verdade continua no banco.
 */
export interface QuizResume {
  session: PracticeSnapshot;
  xp: number;
  tries: number;
  hints: number;
  answered: number;
  correct: number;
  proficient: number;
  wrong: string[];
  /** Resposta já corrigida da questão atual, para voltar na tela da correção (e não responder de novo). */
  last: { answer: Answer; result: GradeResult } | null;
}
export interface LessonResume {
  at: number;
  step: number;
  phase: 'read' | 'quiz';
  quiz: QuizResume | null;
}

const PREFIX = 'sq-licao:';
export const RESUME_DAYS = 3;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;
function storage(): Store | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadResume(lessonId: string, now = Date.now(), store: Store | null = storage()): LessonResume | null {
  try {
    const raw = store?.getItem(PREFIX + lessonId);
    if (!raw) return null;
    const v = JSON.parse(raw) as LessonResume;
    if (typeof v?.at !== 'number' || now - v.at > RESUME_DAYS * 86_400_000 || (v.phase !== 'read' && v.phase !== 'quiz')) {
      store?.removeItem(PREFIX + lessonId);
      return null;
    }
    return { at: v.at, step: Math.max(0, Math.floor(Number(v.step) || 0)), phase: v.phase, quiz: v.quiz ?? null };
  } catch {
    return null;
  }
}

/** Atualiza só o que mudou. Sem espaço ou sem permissão, a lição funciona igual, só não lembra. */
export function saveResume(lessonId: string, patch: Partial<Omit<LessonResume, 'at'>>, now = Date.now(), store: Store | null = storage()): void {
  try {
    const cur = loadResume(lessonId, now, store) ?? { at: now, step: 0, phase: 'read' as const, quiz: null };
    store?.setItem(PREFIX + lessonId, JSON.stringify({ ...cur, ...patch, at: now }));
  } catch {
    /* sem espaço */
  }
}

export function clearResume(lessonId: string, store: Store | null = storage()): void {
  try {
    store?.removeItem(PREFIX + lessonId);
  } catch {
    /* sem permissão */
  }
}
