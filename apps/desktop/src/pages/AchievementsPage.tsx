import { useQuery } from '@tanstack/react-query';
import { Lock, Trophy } from 'lucide-react';
import { ACHIEVEMENTS } from '@sq/core';
import { useApp } from '../lib/app';
import { useProfile } from '../lib/settings';
import { Card, Progress, Spinner, cx } from '../ui/kit';
import { fmtDate, t } from '../lib/i18n';

export function AchievementsPage() {
  const { repo, study } = useApp();
  const { profile } = useProfile();
  const data = useQuery({
    queryKey: ['achievements', profile.dailyGoalMinutes],
    queryFn: async () => ({
      stats: await study.achievementStats(profile.dailyGoalMinutes, profile.restWeekdays),
      unlocked: new Map((await repo.listAchievements()).map((a) => [a.key, a.unlockedAt])),
    }),
  });
  if (!data.data) return <div className="p-8"><Spinner /></div>;
  const { stats, unlocked } = data.data;
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-8 sm:py-8">
      <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{t('Conquistas')}</h1>
      <p className="mb-6 text-sm text-ink-400">{t('{feitas} de {total} · elas premiam o que você aprendeu, não o tempo com o app aberto.', { feitas: unlocked.size, total: ACHIEVEMENTS.length })}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {ACHIEVEMENTS.map((a) => {
          const at = unlocked.get(a.key);
          const [cur, goal] = a.progress(stats);
          return (
            <Card key={a.key} className={cx('flex items-start gap-4 p-4', !at && 'opacity-80')}>
              <div className={cx('grid size-11 shrink-0 place-items-center rounded-xl', at ? 'bg-xp-500/15 text-xp-400' : 'bg-ink-800 text-ink-500')}>
                {at ? <Trophy className="size-5" /> : <Lock className="size-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{t(a.title)}</div>
                <div className="text-sm text-ink-400">{t(a.description)}</div>
                {at ? (
                  <div className="mt-2 text-xs text-xp-400">{t('Conquistada em {data}', { data: fmtDate(at) })}</div>
                ) : (
                  <div className="mt-2 flex items-center gap-2"><Progress value={cur / goal} className="h-1.5 flex-1" /><span className="text-xs text-ink-400">{cur}/{goal}</span></div>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
