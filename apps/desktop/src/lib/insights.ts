import type { Repo } from '@sq/core';
import { t, tk } from './i18n';

/** Estatísticas avançadas (Premium), calculadas só com os dados deste aparelho. */
export interface TrackInsight { trackId: string; title: string; answered: number; correct: number; accuracy: number }
export interface Insights {
  days: { date: string; minutes: number }[]; // últimos 30 dias, do mais antigo ao de hoje
  totalMinutes: number;
  activeDays: number;
  bestWeekday: string | null;
  tracks: TrackInsight[]; // ordenado do pior para o melhor acerto
  weakest: TrackInsight | null;
  answered: number;
  accuracy: number | null;
  accuracyTrend: number | null; // acerto dos últimos 7 dias menos o dos 7 anteriores, em pontos
  concepts: { mastered: number; learning: number; weak: number; due: number };
}

/** Dia da semana devolvido em bestWeekday (português); quem exibe chama t(bestWeekday). */
const WEEKDAYS = [tk('domingo'), tk('segunda'), tk('terça'), tk('quarta'), tk('quinta'), tk('sexta'), tk('sábado')];
const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export async function computeInsights(repo: Repo, now = new Date()): Promise<Insights> {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
  const sessions = await repo.sessionsSince(start.toISOString());
  const perDay = new Map<string, number>();
  const perWeekday = new Array(7).fill(0) as number[];
  for (const s of sessions) {
    const d = new Date(s.startedAt);
    const min = s.activeMs / 60000;
    perDay.set(localDay(d), (perDay.get(localDay(d)) ?? 0) + min);
    perWeekday[d.getDay()]! += min;
  }
  const days = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    return { date: localDay(d), minutes: Math.round(perDay.get(localDay(d)) ?? 0) };
  });
  const totalMinutes = days.reduce((a, d) => a + d.minutes, 0);
  const best = perWeekday.reduce((bi, v, i, arr) => (v > arr[bi]! ? i : bi), 0);

  // Acerto por trilha: tentativa → questão → unidade → trilha.
  const attempts = (await repo.recentAttempts(3000)).filter((a) => a.context !== 'placement');
  const questions = new Map((await repo.getQuestions([...new Set(attempts.map((a) => a.questionId))])).map((q) => [q.id, q]));
  const unitTrack = new Map<string, string>();
  const trackTitle = new Map<string, string>();
  for (const unitId of new Set([...questions.values()].map((q) => q.unitId))) {
    const u = await repo.getUnit(unitId);
    if (!u) continue;
    unitTrack.set(unitId, u.trackId);
    if (!trackTitle.has(u.trackId)) trackTitle.set(u.trackId, (await repo.getTrack(u.trackId))?.title ?? t('Trilha'));
  }
  const byTrack = new Map<string, { answered: number; correct: number }>();
  const weekMs = 7 * 86_400_000;
  const recent = { n: 0, c: 0 };
  const before = { n: 0, c: 0 };
  for (const a of attempts) {
    const q = questions.get(a.questionId);
    const t = q && unitTrack.get(q.unitId);
    if (t) {
      const x = byTrack.get(t) ?? { answered: 0, correct: 0 };
      x.answered++;
      if (a.correct) x.correct++;
      byTrack.set(t, x);
    }
    const age = now.getTime() - Date.parse(a.createdAt);
    const bucket = age < weekMs ? recent : age < 2 * weekMs ? before : null;
    if (bucket) { bucket.n++; if (a.correct) bucket.c++; }
  }
  const tracks = [...byTrack.entries()]
    .map(([trackId, x]) => ({ trackId, title: trackTitle.get(trackId) ?? t('Trilha'), ...x, accuracy: x.correct / x.answered }))
    .sort((a, b) => a.accuracy - b.accuracy);
  const answered = attempts.length;
  const correct = attempts.filter((a) => a.correct).length;

  const states = [...(await repo.getConceptStates()).values()];
  const concepts = { mastered: 0, learning: 0, weak: 0, due: 0 };
  for (const s of states) {
    if (s.mastery >= 0.8) concepts.mastered++;
    else if (s.mastery >= 0.5) concepts.learning++;
    else concepts.weak++;
    if (s.dueAt && Date.parse(s.dueAt) <= now.getTime()) concepts.due++;
  }

  return {
    days,
    totalMinutes,
    activeDays: days.filter((d) => d.minutes > 0).length,
    bestWeekday: totalMinutes > 0 ? WEEKDAYS[best]! : null,
    tracks,
    weakest: tracks.find((t) => t.answered >= 5) ?? null,
    answered,
    accuracy: answered ? correct / answered : null,
    accuracyTrend: recent.n >= 5 && before.n >= 5 ? Math.round((recent.c / recent.n - before.c / before.n) * 100) : null,
    concepts,
  };
}
