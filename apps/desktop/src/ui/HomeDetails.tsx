import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Crown, Lock, Trophy } from 'lucide-react';
import { addDaysKey, fmtMin, localDayKey, type DateOnly, studiedDays } from '@sq/core';
import { useApp } from '../lib/app';
import {
  CAT_COLOR_LABEL, addMonths, bestFireStreak, catProgress, loadTodayDetail, monthGoalPace, monthMinutes, monthWeeks, weekSummary, type DetailRow,
} from '../lib/homeDetails';
import { FIRE_CAT_DAYS } from '../lib/cat';
import { fmtDate, t, tn } from '../lib/i18n';
import { TalkingCat } from './TalkingCat';
import { CatBreedPicker, useCatBreed } from './CatBreedPicker';
import { Button, Modal, Progress, Spinner, cx } from './kit';
import { openPremiumSite } from '../lib/premium';

/**
 * Telinhas de detalhe do Início: tocar num card (ofensiva, XP, minutos, gatinho) abre uma "folha"
 * que sobe de baixo no celular e aparece no meio da tela no computador (o Modal do kit já faz isso).
 */
export type HomeDetailKind = 'fire' | 'xp' | 'today' | 'month' | 'cat' | 'week';

export interface HomeDetailStats {
  fire: { count: number; missed: number; daysLeft: number };
  xpToday: number;
  xpGoal: number;
  minutesToday: number;
  dailyGoalMinutes: number;
  minutesMonth: number;
  monthGoalMinutes: number;
  minutesByDay: Map<DateOnly, number>;
  restWeekdays: number[];
}

const TITLES: Record<HomeDetailKind, () => string> = {
  fire: () => t('Ofensiva'),
  xp: () => t('XP de hoje'),
  today: () => t('Minutos de hoje'),
  month: () => t('Minutos do mês'),
  cat: () => t('Personalizar gatinho'),
  week: () => t('Últimos 7 dias'),
};

export function HomeDetailSheet({ kind, stats, premium, onClose }: { kind: HomeDetailKind | null; stats: HomeDetailStats; premium: boolean; onClose: () => void }) {
  return (
    <Modal open={!!kind} onClose={onClose} title={kind ? TITLES[kind]() : ''}>
      {kind === 'fire' && <FireDetail stats={stats} />}
      {kind === 'xp' && <XpDetail stats={stats} />}
      {kind === 'today' && <TodayDetail stats={stats} />}
      {kind === 'month' && <MonthDetail stats={stats} />}
      {kind === 'cat' && <CatDetail stats={stats} />}
      {kind === 'week' && <WeekDetail stats={stats} premium={premium} />}
    </Modal>
  );
}

function Big({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="flex-1 rounded-2xl bg-ink-850 px-4 py-3">
      <div className="text-[24px] font-bold leading-tight tracking-tight tabular-nums">{value}</div>
      <div className="text-[13px] text-ink-400">{label}</div>
    </div>
  );
}

/** Lista "nome ........ valor" (XP por lição, minutos por lição). */
function Rows({ rows, fmt, empty }: { rows: DetailRow[]; fmt: (n: number) => string; empty: string }) {
  if (!rows.length) return <p className="rounded-2xl bg-ink-850 px-4 py-3 text-[14px] text-ink-400">{empty}</p>;
  return (
    <ul className="divide-y divide-ink-700 overflow-hidden rounded-lg border border-ink-700 bg-folha">
      {rows.map((r) => (
        <li key={r.key} className="flex items-center gap-3 px-4 py-2.5 text-[14px]">
          <span className="min-w-0 flex-1 truncate">{r.label}</span>
          <span className="shrink-0 font-semibold tabular-nums">{fmt(r.value)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Barrinhas por dia; a barra fica colorida quando o dia bateu a meta. */
function Bars({ items, goal, unit, every = 1 }: { items: { date: DateOnly; value: number }[]; goal: number; unit: (n: number) => string; every?: number }) {
  const top = Math.max(goal, ...items.map((i) => i.value), 1);
  const today = localDayKey(new Date());
  return (
    <div className="flex h-28 items-end gap-[3px]">
      {items.map((d, k) => (
        <div key={d.date} className="flex h-full min-w-0 flex-1 flex-col items-center gap-1.5">
          <div className="flex w-full flex-1 items-end">
            <div title={`${fmtDate(d.date, { day: 'numeric', month: 'short' })}: ${unit(d.value)}`}
              className={cx('w-full rounded-[4px]', d.value >= goal ? 'bg-brand-500' : d.value > 0 ? 'bg-ink-500' : 'bg-ink-700')}
              style={{ height: `${Math.max(5, (d.value / top) * 100)}%` }} />
          </div>
          <span className={cx('text-[11px] tabular-nums', d.date === today ? 'font-semibold text-ink-100' : 'text-ink-400', k % every !== 0 && d.date !== today && 'invisible')}>
            {every === 1 ? fmtDate(d.date, { weekday: 'narrow' }) : Number(d.date.slice(8))}
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Ofensiva ────────────────────────────────────────────────────────────────
function FireDetail({ stats }: { stats: HomeDetailStats }) {
  const today = localDayKey(new Date());
  const studied = useMemo(() => studiedDays(stats.minutesByDay), [stats.minutesByDay]);
  const best = Math.max(stats.fire.count, bestFireStreak(studied, today, new Set(stats.restWeekdays)));
  const thisMonth = today.slice(0, 7);
  const firstMonth = [...studied].sort()[0]?.slice(0, 7) ?? thisMonth;
  const [month, setMonth] = useState(thisMonth);
  const studiedInMonth = [...studied].filter((d) => d.startsWith(month)).length;
  // Cabeçalho D S T Q Q S S no idioma do aluno (7 de janeiro de 2024 foi um domingo).
  const weekdays = Array.from({ length: 7 }, (_, i) => fmtDate(addDaysKey('2024-01-07', i), { weekday: 'narrow' }));
  return (
    <div className="space-y-5">
      <div className="flex gap-3">
        <Big value={<>🔥 {stats.fire.count}</>} label={tn(stats.fire.count, 'dia de ofensiva agora', 'dias de ofensiva agora')} />
        <Big value={<span className="inline-flex items-center gap-1.5"><Trophy className="size-5 text-xp-400" /> {best}</span>} label={t('seu recorde')} />
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between">
          <button type="button" aria-label={t('Mês anterior')} disabled={month <= firstMonth} onClick={() => setMonth(addMonths(month, -1))}
            className="rounded-full p-1.5 text-ink-300 hover:bg-ink-800 disabled:opacity-30"><ChevronLeft className="size-4" /></button>
          <div className="text-[15px] font-semibold capitalize">{fmtDate(`${month}-15`, { month: 'long', year: 'numeric' })}</div>
          <button type="button" aria-label={t('Próximo mês')} disabled={month >= thisMonth} onClick={() => setMonth(addMonths(month, 1))}
            className="rounded-full p-1.5 text-ink-300 hover:bg-ink-800 disabled:opacity-30"><ChevronRight className="size-4" /></button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {weekdays.map((w, i) => <div key={i} className="pb-1 text-[11px] font-medium uppercase text-ink-400">{w}</div>)}
          {monthWeeks(month).flat().map((d, i) => d ? (
            <div key={d} title={studied.has(d) ? t('Estudou neste dia') : undefined}
              className={cx('grid aspect-square place-items-center rounded-full text-[13px] tabular-nums',
                studied.has(d) ? 'bg-xp-500 font-semibold text-ink-950' : d > today ? 'text-ink-600' : 'text-ink-300',
                d === today && 'ring-2 ring-brand-500 ring-offset-2 ring-offset-ink-900')}>
              {Number(d.slice(8))}
            </div>
          ) : <div key={`v${i}`} />)}
        </div>
        <p className="mt-3 text-[13px] text-ink-400">{tn(studiedInMonth, 'Você estudou em {n} dia deste mês.', 'Você estudou em {n} dias deste mês.')}</p>
      </div>
      <p className="text-[13px] text-ink-400">{t('A ofensiva conta os dias em que você estudou. Ela só zera se você ficar 3 dias seguidos sem estudar.')}</p>
    </div>
  );
}

// ── XP de hoje ──────────────────────────────────────────────────────────────
function useTodayDetail() {
  const { repo } = useApp();
  return useQuery({ queryKey: ['home-detail-today'], queryFn: () => loadTodayDetail(repo), staleTime: 0 });
}

function XpDetail({ stats }: { stats: HomeDetailStats }) {
  const q = useTodayDetail();
  const left = Math.max(0, stats.xpGoal - stats.xpToday);
  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[24px] font-bold tracking-tight tabular-nums">{t('{xp} XP', { xp: stats.xpToday })}</span>
          <span className="text-[13px] text-ink-400">{t('meta: {xp} XP', { xp: stats.xpGoal })}</span>
        </div>
        <Progress value={stats.xpToday / Math.max(1, stats.xpGoal)} color="xp" className="mt-2" />
        <p className="mt-2 text-[14px] text-ink-300">{left ? t('Faltam {xp} XP para a meta de hoje.', { xp: left }) : t('Meta de XP de hoje batida!')}</p>
      </div>
      <section>
        <h4 className="mb-2 text-[13px] font-medium text-ink-400">{t('De onde veio o XP de hoje')}</h4>
        {q.isLoading || !q.data ? <Spinner /> : (
          <Rows rows={q.data.xpRows} fmt={(n) => `+${n} XP`} empty={t('Nenhum XP hoje ainda. Faça uma lição ou exercícios para ganhar.')} />
        )}
      </section>
      <section>
        <h4 className="mb-2 text-[13px] font-medium text-ink-400">{t('XP nos últimos 7 dias')}</h4>
        {q.data && <Bars items={q.data.xpWeek.map((d) => ({ date: d.date, value: d.xp }))} goal={stats.xpGoal} unit={(n) => `${n} XP`} />}
      </section>
    </div>
  );
}

// ── Minutos de hoje ─────────────────────────────────────────────────────────
function TodayDetail({ stats }: { stats: HomeDetailStats }) {
  const q = useTodayDetail();
  const left = Math.max(0, stats.dailyGoalMinutes - stats.minutesToday);
  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[24px] font-bold tracking-tight tabular-nums">{stats.minutesToday} min</span>
          <span className="text-[13px] text-ink-400">{t('meta: {min} min', { min: stats.dailyGoalMinutes })}</span>
        </div>
        <Progress value={stats.minutesToday / Math.max(1, stats.dailyGoalMinutes)} className="mt-2" />
        <p className="mt-2 text-[14px] text-ink-300">{left ? t('Faltam {min} min para a meta de hoje.', { min: left }) : t('Meta de hoje cumprida. Ótimo trabalho!')}</p>
      </div>
      <section>
        <h4 className="mb-2 text-[13px] font-medium text-ink-400">{t('Tempo por lição hoje')}</h4>
        {q.isLoading || !q.data ? <Spinner /> : (
          <Rows rows={q.data.minuteRows} fmt={fmtMin} empty={t('Você ainda não estudou hoje. Só conta o tempo em que você está mexendo no app.')} />
        )}
      </section>
    </div>
  );
}

// ── Minutos do mês ──────────────────────────────────────────────────────────
function MonthDetail({ stats }: { stats: HomeDetailStats }) {
  const today = localDayKey(new Date());
  const days = monthMinutes(stats.minutesByDay, today);
  const { remaining, perDay } = monthGoalPace(stats.minutesMonth, stats.monthGoalMinutes, today);
  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[24px] font-bold tracking-tight tabular-nums">{fmtMin(stats.minutesMonth)}</span>
          <span className="text-[13px] text-ink-400">{t('meta do mês: {tempo}', { tempo: fmtMin(stats.monthGoalMinutes) })}</span>
        </div>
        <Progress value={stats.minutesMonth / Math.max(1, stats.monthGoalMinutes)} className="mt-2" />
        <p className="mt-2 text-[14px] text-ink-300">
          {remaining ? t('Faltam {tempo} para a meta do mês. Dá {min} min por dia até o fim do mês.', { tempo: fmtMin(remaining), min: perDay }) : t('Meta do mês cumprida!')}
        </p>
      </div>
      <section>
        <h4 className="mb-2 text-[13px] font-medium capitalize text-ink-400">{fmtDate(today, { month: 'long' })}</h4>
        <Bars items={days.map((d) => ({ date: d.date, value: d.minutes }))} goal={stats.dailyGoalMinutes} unit={(n) => `${n} min`} every={5} />
        <p className="mt-2 text-[12px] text-ink-400">{t('A barra fica colorida nos dias em que você bateu a meta de {min} min.', { min: stats.dailyGoalMinutes })}</p>
      </section>
    </div>
  );
}

// ── Gatinho ─────────────────────────────────────────────────────────────────
function CatDetail({ stats }: { stats: HomeDetailStats }) {
  const count = Math.max(0, stats.fire.count);
  const p = catProgress(count);
  const breed = useCatBreed();
  const custom = breed.id !== 'padrao';
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4">
        <TalkingCat streak={count} size={104} breed={breed} idle bubbleSide="right" />
        <div className="min-w-0 flex-1">
          <div className="text-[13px] text-ink-400">{custom ? t('Raça') : t('Cor de agora')}</div>
          <div className="text-[20px] font-semibold tracking-tight">{custom ? t(breed.label) : t(CAT_COLOR_LABEL[p.color])}</div>
          {custom && <div className="text-[13px] text-ink-400">{count === 0 ? t('Desbotado até a ofensiva acender') : p.color === 'fire' ? t('Gato de fogo') : t('Ofensiva acesa')}</div>}
          <Progress value={Math.min(1, count / FIRE_CAT_DAYS)} color="xp" className="mt-2" />
          <div className="mt-1 text-[12px] tabular-nums text-ink-400">{t('{n} de {total} dias', { n: Math.min(count, FIRE_CAT_DAYS), total: FIRE_CAT_DAYS })}</div>
        </div>
      </div>
      <p className="text-[14px] text-ink-300">
        {p.color === 'fire' ? t('Ele já é o gato de fogo! Continue a ofensiva para ele ficar assim.')
          : count === 0 ? (custom ? t('Estude hoje para acender a ofensiva e o gatinho ganhar cor.') : t('Estude hoje para acender a ofensiva: o gatinho fica laranja e vai ficando mais forte a cada dia.'))
          : tn(p.daysToFire, 'Falta {n} dia de ofensiva para ele virar o gato de fogo.', 'Faltam {n} dias de ofensiva para ele virar o gato de fogo.')}
      </p>
      <p className="text-[12px] text-ink-400">{t('Toque no gatinho para ele brincar e falar.')}</p>
      <div className="border-t border-ink-700 pt-4"><CatBreedPicker /></div>
    </div>
  );
}

// ── Últimos 7 dias (detalhe só no Premium) ──────────────────────────────────
function WeekDetail({ stats, premium }: { stats: HomeDetailStats; premium: boolean }) {
  const today = localDayKey(new Date());
  const w = weekSummary(stats.minutesByDay, today, stats.dailyGoalMinutes);
  const q = useTodayDetail();
  const chart = <Bars items={w.days.map((d) => ({ date: d.date, value: d.minutes }))} goal={stats.dailyGoalMinutes} unit={(n) => `${n} min`} />;
  if (!premium) {
    // Conta grátis: o mesmo gráfico do card e um aviso curto; o detalhe de cada dia fica no Premium.
    return (
      <div className="space-y-5">
        {chart}
        <div className="rounded-2xl bg-ink-850 px-4 py-4">
          <div className="flex items-center gap-1.5 text-[14px] font-semibold"><Lock className="size-4 text-ink-400" /> {t('Detalhe da semana no Premium')}</div>
          <p className="mt-1 text-[13px] text-ink-400">{t('Veja o tempo, o XP e as lições de cada dia, sua média e a comparação com a semana passada.')}</p>
          <Button size="sm" className="mt-3" onClick={() => void openPremiumSite()}><Crown className="size-3.5" /> {t('Torne-se Premium')}</Button>
        </div>
      </div>
    );
  }
  const diff = w.total - w.prevTotal;
  const xpOf = new Map(q.data?.xpWeek.map((d) => [d.date, d]) ?? []);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <Big value={fmtMin(w.total)} label={t('estudados na semana')} />
        <Big value={fmtMin(w.avg)} label={t('por dia, em média')} />
        <Big value={`${w.goalsMet}/7`} label={t('metas batidas')} />
        <Big value={diff === 0 ? '=' : `${diff > 0 ? '+' : '−'}${fmtMin(Math.abs(diff))}`} label={t('que na semana passada')} />
      </div>
      {chart}
      <ul className="divide-y divide-ink-700 overflow-hidden rounded-lg border border-ink-700 bg-folha">
        {[...w.days].reverse().map((d) => {
          const x = xpOf.get(d.date);
          return (
            <li key={d.date} className="flex items-center gap-3 px-4 py-2.5 text-[14px]">
              <span className={cx('size-2 shrink-0 rounded-full', d.met ? 'bg-brand-500' : d.minutes > 0 ? 'bg-ink-500' : 'bg-ink-700')} />
              <span className="min-w-0 flex-1 truncate capitalize">{d.date === today ? t('Hoje') : fmtDate(d.date, { weekday: 'long', day: 'numeric' })}</span>
              <span className="shrink-0 text-[13px] tabular-nums text-ink-400">
                {x ? `${x.xp} XP · ${tn(x.lessons, '{n} lição', '{n} lições')} · ` : ''}<span className="font-semibold text-ink-100">{d.minutes} min</span>
              </span>
            </li>
          );
        })}
      </ul>
      {w.best && <p className="text-[13px] text-ink-400">{t('Seu melhor dia foi {dia}, com {min} min.', { dia: fmtDate(w.best.date, { weekday: 'long' }), min: w.best.minutes })}</p>}
    </div>
  );
}
