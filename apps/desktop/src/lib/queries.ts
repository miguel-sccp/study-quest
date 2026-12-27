import { useQuery, useQueryClient } from '@tanstack/react-query';
import { localDayKey, type Track } from '@sq/core';
import { useApp } from './app';
import { useProfile } from './settings';
import { loadPlan, planStatus, type PlanBundle, type PlanStatus } from './plan';

export function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

export function useSubjects() {
  const { repo } = useApp();
  return useQuery({ queryKey: ['subjects'], queryFn: () => repo.listSubjects() });
}

export function useTracks() {
  const { repo } = useApp();
  return useQuery({ queryKey: ['tracks'], queryFn: () => repo.listTracks() });
}

export function useTrackView(id: string | undefined) {
  const { study } = useApp();
  return useQuery({ queryKey: ['track', id], queryFn: () => study.trackView(id!), enabled: !!id });
}

export function useStats() {
  const { study } = useApp();
  const { profile } = useProfile();
  return useQuery({ queryKey: ['stats', profile.dailyGoalMinutes], queryFn: () => study.stats(profile.dailyGoalMinutes, profile.restWeekdays) });
}

export interface TrackSummary {
  track: Track;
  lessons: number;
  completed: number;
  /** Próxima etapa liberada ("Continue daqui" no Início). */
  next: { id: string; title: string; minutes: number; boss: boolean } | null;
  mastery: number;
  needsContent: number;
  plan: PlanBundle | null;
  status: PlanStatus | null;
}

/** Everything the dashboard shows, computed locally. */
export function useDashboard() {
  const { repo, study } = useApp();
  const { profile } = useProfile();
  return useQuery({
    queryKey: ['dashboard', profile.dailyGoalMinutes],
    queryFn: async () => {
      const stats = await study.stats(profile.dailyGoalMinutes, profile.restWeekdays);
      const recent = Array.from({ length: 14 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - 13 + i);
        return Math.round(stats.minutesByDay.get(localDayKey(d)) ?? 0);
      });
      const tracks = (await repo.listTracks()).filter((t) => t.status === 'active');
      const summaries: TrackSummary[] = [];
      for (const t of tracks) {
        const view = await study.trackView(t.id);
        if (!view) continue;
        const regular = view.tree.lessons.filter((l) => l.kind !== 'boss');
        const completedSet = new Set([...view.progress.values()].filter((p) => p.status === 'completed').map((p) => p.lessonId));
        const masteries = [...view.concepts.values()].map((c) => c.mastery);
        const plan = await loadPlan(repo, t.id);
        const next = view.tree.lessons.find((l) => view.statuses.get(l.id) === 'available');
        summaries.push({
          track: t,
          lessons: view.tree.lessons.length,
          completed: view.tree.lessons.filter((l) => completedSet.has(l.id)).length,
          next: next ? { id: next.id, title: next.title, minutes: next.estMinutes, boss: next.kind === 'boss' } : null,
          mastery: view.tree.concepts.length ? masteries.reduce((a, b) => a + b, 0) / view.tree.concepts.length : 0,
          needsContent: regular.filter((l) => l.status === 'needs_content').length,
          plan,
          status: plan ? planStatus(plan, completedSet, recent) : null,
        });
      }
      const review = await study.reviewQueue({ limit: 10 });
      const exams = (await repo.listExams()).filter((e) => e.date >= localDayKey(new Date()));
      const mistakes = await study.mistakesQueue({ limit: 1 });
      return { stats, summaries, reviewDue: review.dueConcepts, mistakesDue: mistakes.due, mistakesWaiting: mistakes.waiting, exams };
    },
  });
}
