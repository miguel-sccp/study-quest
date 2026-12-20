import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useApp } from './app';

export interface Profile {
  name: string;
  dailyGoalMinutes: number;
  /** Weekdays the student does not study (do not break the streak). 0=Sun. */
  restWeekdays: number[];
  onboarded: boolean;
  /** Id do avatar (veja lib/avatar.ts). */
  avatar?: string;
  /** Moldura escolhida (veja FRAMES em lib/avatar.ts). */
  frame?: string;
  /** Meta do mês, em horas de estudo. */
  monthlyGoalHours?: number;
}
export const DEFAULT_MONTHLY_GOAL_HOURS = 10;
export const DEFAULT_PROFILE: Profile = { name: '', dailyGoalMinutes: 30, restWeekdays: [], onboarded: false };

export function useProfile() {
  const { repo } = useApp();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['profile'], queryFn: async () => ({ ...DEFAULT_PROFILE, ...(await repo.getSetting<Partial<Profile>>('profile', {})) }) });
  const save = async (p: Partial<Profile>) => {
    const next = { ...(q.data ?? DEFAULT_PROFILE), ...p };
    await repo.setSetting('profile', next);
    await qc.invalidateQueries({ queryKey: ['profile'] });
    await qc.invalidateQueries({ queryKey: ['stats'] });
  };
  return { profile: q.data ?? DEFAULT_PROFILE, loading: q.isLoading, save };
}
