import type { Repo } from '@sq/core';
import type { EnemArea } from '@sq/core';
import type { EnemMockRecord } from './enem';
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
  /** Simulados ENEM terminados no mês (ficam à parte: não são questões das trilhas). */
  enem: { mocks: number; answered: number; right: number; areas: { area: EnemArea; answered: number; right: number }[] };
}

/** Soma os simulados ENEM terminados no mês, por área. Questão em branco conta como erro. */
export function summarizeEnem(mocks: EnemMockRecord[], month: string): MonthlyReport['enem'] {
  const done = mocks.filter((m) => m.finishedAt && monthKey(new Date(m.finishedAt)) === month);
  const by = new Map<EnemArea, { answered: number; right: number }>();
  for (const m of done)
    m.questions.forEach((q, i) => {
      const x = by.get(q.area) ?? { answered: 0, right: 0 };
      x.answered++;
      if (m.answers[i] === q.correct) x.right++;
      by.set(q.area, x);
    });
  const areas = [...by].map(([area, x]) => ({ area, ...x })).sort((a, b) => a.right / a.answered - b.right / b.answered);
  return { mocks: done.length, answered: areas.reduce((n, a) => n + a.answered, 0), right: areas.reduce((n, a) => n + a.right, 0), areas };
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

/** `onlyTracks`: conta só as respostas dessas trilhas (as da turma, para o professor). */
export async function computeMonthlyReport(repo: Repo, now = new Date(), onlyTracks?: readonly string[]): Promise<MonthlyReport> {
  const month = monthKey(now);
  const prevMonth = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const since = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString();
  const only = onlyTracks ? ` AND t.id IN (${onlyTracks.map(() => '?').join(',') || "''"})` : '';
  const rows = await repo.db.select<{ correct: number; created_at: string; subject: string | null }>(
    `SELECT a.correct, a.created_at, s.name AS subject
       FROM attempt a
       JOIN question q ON q.id = a.question_id
       JOIN unit u ON u.id = q.unit_id
       JOIN track t ON t.id = u.track_id
       LEFT JOIN subject s ON s.id = t.subject_id
      WHERE a.created_at >= ? AND a.context <> 'placement'${only}`,
    [since, ...(onlyTracks ?? [])],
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
    enem: summarizeEnem(await repo.getSetting<EnemMockRecord[]>('enemMocks', []), month),
  };
}
