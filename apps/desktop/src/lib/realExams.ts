import { newId, nowIso, type EnemArea, type EnemQuestion, type Repo } from '@sq/core';
import { saveEnemMock, type EnemMockRecord } from './enem';

/**
 * Questões de provas reais (Enem/Inep, ITA e outros vestibulares), guardadas no app.
 *
 * Regras para entrar no banco (veja docs/QUESTOES-REAIS.md):
 * - enunciado e alternativas copiados do caderno oficial, sem mudar nada;
 * - resposta pelo gabarito oficial da instituição (questão anulada não entra);
 * - fica de fora questão com texto, imagem, gráfico, tabela ou mapa de terceiros
 *   (linhas "Disponível em", "Adaptado de", autor, jornal) e prova com restrição de uso.
 */
export interface QuestionSource {
  /** Ex.: 'Enem', 'ITA'. */
  exam: string;
  year: number;
  /** Ex.: '2º dia, caderno 7 (azul)'. */
  booklet?: string;
  number: number;
  /** Página oficial da prova (não o PDF). */
  url: string;
}
export type RealQuestion = EnemQuestion & { source: QuestionSource };

/** Banco de questões reais. Vazio até as provas oficiais serem conferidas. */
export const REAL_QUESTIONS: RealQuestion[] = [];

export const sourceLabel = (s: QuestionSource) => `${s.exam} ${s.year}${s.booklet ? `, ${s.booklet}` : ''}, questão ${s.number}`;

export function realCount(areas: EnemArea[], bank: RealQuestion[] = REAL_QUESTIONS): number {
  return bank.filter((q) => areas.includes(q.area)).length;
}

/** Sorteia até `perArea` questões reais de cada área, sem repetir, e embaralha a ordem das áreas não. */
export function pickRealQuestions(areas: EnemArea[], perArea: number, bank: RealQuestion[] = REAL_QUESTIONS, rand: () => number = Math.random): RealQuestion[] {
  const out: RealQuestion[] = [];
  for (const a of areas) {
    const pool = bank.filter((q) => q.area === a);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [pool[i], pool[j]] = [pool[j]!, pool[i]!];
    }
    out.push(...pool.slice(0, perArea));
  }
  return out;
}

export async function createRealMock(repo: Repo, areas: EnemArea[], perArea: number): Promise<EnemMockRecord> {
  const questions = pickRealQuestions(areas, perArea);
  if (!questions.length) throw new Error('Ainda não há questões de provas reais para essas áreas.');
  const used = [...new Set(questions.map((q) => q.area))];
  const rec: EnemMockRecord = { id: newId('enem_'), createdAt: nowIso(), kind: 'real', areas: used, questions, answers: questions.map(() => null), finishedAt: null, timeMs: 0 };
  await saveEnemMock(repo, rec);
  return rec;
}
