import type { Repo } from '@sq/core';
import { fmtDate, t } from './i18n';

/** Relatório do mês: em qual matéria a pessoa mais erra. Só com os dados deste aparelho. */
export interface SubjectMonth { subject: string; answered: number; wrong: number; accuracy: number }
export interface MonthlyReport {
  month: string; // AAAA-MM
  label: string; // "dezembro de 2026"
  subjects: SubjectMonth[]; // da que mais erra para a que menos erra
  mostWrong: SubjectMonth | null;
  answered: number;
  wrong: number;
  previous: { mostWrong: string | null; accuracy: number | null };
}

const pad = (n: number) => String(n).padStart(2, '0');
export const monthKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return fmtDate(new Date(y!, m! - 1, 1), { month: 'long', year: 'numeric' });
}

/** Junta as tentativas por matéria. A matéria que "mais erra" é a com mais erros; empate, a de pior acerto. */
export function summarize(rows: { subject: string; correct: boolean }[]): SubjectMonth[] {
  const by = new Map<string, { answered: number; wrong: number }>();
  for (const r of rows) {
    const x = by.get(r.subject) ?? { answered: 0, wrong: 0 };
    x.answered++;
    if (!r.correct) x.wrong++;
    by.set(r.subject, x);
  }
  return [...by.entries()]
    .map(([subject, x]) => ({ subject, ...x, accuracy: (x.answered - x.wrong) / x.answered }))
    .sort((a, b) => b.wrong - a.wrong || a.accuracy - b.accuracy);
}

export async function computeMonthlyReport(repo: Repo, now = new Date()): Promise<MonthlyReport> {
  const month = monthKey(now);
  const prevMonth = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const since = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString();
  const rows = await repo.db.select<{ correct: number; created_at: string; subject: string | null }>(
    `SELECT a.correct, a.created_at, s.name AS subject
       FROM attempt a
       JOIN question q ON q.id = a.question_id
       JOIN unit u ON u.id = q.unit_id
       JOIN track t ON t.id = u.track_id
       LEFT JOIN subject s ON s.id = t.subject_id
      WHERE a.created_at >= ? AND a.context <> 'placement'`,
    [since],
  );
  const inMonth = (key: string) => rows
    .filter((r) => monthKey(new Date(String(r.created_at))) === key)
    .map((r) => ({ subject: r.subject ?? t('Sem matéria'), correct: Number(r.correct) === 1 }));
  const cur = inMonth(month);
  const prev = inMonth(prevMonth);
  const subjects = summarize(cur);
  const prevSubjects = summarize(prev);
  const wrong = cur.filter((r) => !r.correct).length;
  return {
    month,
    label: monthLabel(month),
    subjects,
    mostWrong: subjects.find((s) => s.wrong > 0) ?? null,
    answered: cur.length,
    wrong,
    previous: {
      mostWrong: prevSubjects.find((s) => s.wrong > 0)?.subject ?? null,
      accuracy: prev.length ? prev.filter((r) => r.correct).length / prev.length : null,
    },
  };
}
