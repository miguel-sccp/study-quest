import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { localDayKey } from '@sq/core';
import { useApp } from './app';
import { useProfile } from './settings';
import { friendsOverview } from './friends';
import { myRankingPosition } from './ranking';
import { myActivities, myGrades } from './teacherPlan';
import {
  filterNotices, friendNotices, friendsAhead, loadNotifPrefs, loadSnapshot, markShown, onNotifPrefsChange, planReminders, rankingNotice,
  saveSnapshot, shownKeys, teacherNotices, timeNotices, type CloudSnapshot, type Notice,
} from './notifications';
import { isAndroidApp, permissionGranted, showNow, syncScheduled } from '../platform/notify';

const TICK_MS = 60_000; // ofensiva e lembrete de estudar
const CLOUD_MS = 10 * 60_000; // amigos, ranking e professor

export function useNotifPrefs() {
  return useSyncExternalStore(onNotifPrefsChange, loadNotifPrefs);
}

/**
 * Roda com o app aberto: confere a hora a cada minuto e a conta a cada 10 minutos (e quando o app volta
 * para a frente). A primeira olhada na conta só guarda como as coisas estão, para não avisar coisas velhas.
 */
export function useNotifier(userId: string | null, cloudOn: boolean) {
  const prefs = useNotifPrefs();
  const { study } = useApp();
  const { profile } = useProfile();
  const qc = useQueryClient();
  const lastCloud = useRef(0);
  const planSig = useRef('');

  useEffect(() => {
    let alive = true;
    const deliver = async (list: Notice[]) => {
      const fresh = filterNotices(list, prefs, shownKeys());
      if (!fresh.length || !(await permissionGranted())) return;
      markShown(fresh.map((n) => n.key));
      for (const n of fresh.slice(0, 3)) await showNow(n).catch(() => undefined);
    };

    const tick = async () => {
      if (!prefs.on) {
        if (planSig.current !== 'off') { planSig.current = 'off'; await syncScheduled([]).catch(() => undefined); }
        return;
      }
      const s = await qc.fetchQuery({ queryKey: ['stats'], queryFn: () => study.stats(profile.dailyGoalMinutes, profile.restWeekdays), staleTime: 30_000 });
      if (!alive) return;
      const now = new Date();
      const day = { fire: s.fire, goalMetToday: s.goalMetToday, minutesToday: s.minutesToday, restDay: profile.restWeekdays.includes(now.getDay()) };
      if (isAndroidApp) {
        // No Android o sistema agenda (chega com o app fechado); refaz só quando o plano muda.
        const plan = planReminders(now, prefs, day, profile.restWeekdays);
        const sig = plan.map((p) => `${p.kind}@${p.at.getTime()}:${p.body}`).join('|');
        if (sig !== planSig.current) { planSig.current = sig; await syncScheduled(plan).catch(() => undefined); }
      } else {
        await deliver(timeNotices(now, prefs, day));
      }
      if (cloudOn && userId && Date.now() - lastCloud.current > CLOUD_MS) await checkCloud();
    };

    const checkCloud = async () => {
      if (!userId) return;
      lastCloud.current = Date.now();
      const prev = loadSnapshot(userId);
      const next: CloudSnapshot = prev ? { ...prev } : { friends: {}, friendsAhead: [], rankPos: null, activities: [], grades: {} };
      const found: Notice[] = [];
      // Cada parte é independente: se uma falhar (sem internet, função ainda não existe), as outras seguem.
      // Sempre atualiza tudo (mesmo o que está desligado), para não avisar coisa velha quando religar.
      const [rows, rank, acts, grades] = await Promise.all([
        friendsOverview().catch(() => null), myRankingPosition().catch(() => null), myActivities().catch(() => null), myGrades().catch(() => null),
      ]);
      if (rows) {
        found.push(...friendNotices(prev, rows));
        next.friends = Object.fromEntries(rows.map((r) => [r.userId, r.status]));
        next.friendsAhead = friendsAhead(rows);
      }
      if (rank) {
        const n = prev ? rankingNotice(prev.rankPos, rank.pos, rank.above) : null;
        if (n) found.push(n);
        next.rankPos = rank.pos;
      }
      found.push(...teacherNotices(prev, acts ?? [], grades ?? []));
      if (acts) next.activities = acts.map((a) => a.id);
      if (grades) next.grades = Object.fromEntries(grades.map((g) => [g.activityId, g.grade]));
      if (!alive) return;
      saveSnapshot(userId, next);
      await deliver(found);
    };

    void tick().catch(() => undefined);
    const id = setInterval(() => void tick().catch(() => undefined), TICK_MS);
    const onShow = () => {
      if (document.visibilityState === 'visible') { lastCloud.current = 0; void tick().catch(() => undefined); }
    };
    document.addEventListener('visibilitychange', onShow);
    return () => { alive = false; clearInterval(id); document.removeEventListener('visibilitychange', onShow); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs, userId, cloudOn, profile.dailyGoalMinutes, profile.restWeekdays.join(','), localDayKey(new Date())]);
}
