import { Trophy } from 'lucide-react';
import { useApp } from './app';
import { useProfile } from './settings';
import { useToast } from '../ui/kit';
import { t } from './i18n';

/** Checks for newly reached achievements after a study activity and announces them. */
export function useAchievementCheck(): () => Promise<void> {
  const { study } = useApp();
  const { profile } = useProfile();
  const toast = useToast();
  return async () => {
    try {
      const fresh = await study.checkAchievements(profile.dailyGoalMinutes, profile.restWeekdays);
      for (const a of fresh) toast(<span className="flex items-center gap-2"><Trophy className="size-4" /> {t('Conquista:')} <b>{t(a.title)}</b></span>, 'xp');
    } catch (e) {
      console.error('achievement check failed', e);
    }
  };
}
