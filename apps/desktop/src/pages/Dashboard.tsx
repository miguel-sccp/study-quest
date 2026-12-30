import { useEffect, useState } from 'react';
import { MathText } from '../ui/MathText';
import { Link, useNavigate } from 'react-router';
import { ArrowRight, BookOpen, ChevronRight, CalendarCheck, CalendarClock, CheckCircle2, Circle, ClipboardCheck, Crown, Lock, PenLine, RotateCcw, Search, Swords, Target } from 'lucide-react';
import { dailyXpGoal, diffDays, fmtMin, localDayKey, masteryLabel, type PlanItem } from '@sq/core';
import { useDashboard, type TrackSummary } from '../lib/queries';
import { DEFAULT_MONTHLY_GOAL_HOURS, useProfile } from '../lib/settings';
import { greetingFor, useTitles } from '../lib/titles';
import { Button, Progress, SectionTitle, Spinner, cx } from '../ui/kit';
import { PeekScene } from '../ui/PeekCat';
import { HomeDetailSheet, type HomeDetailKind } from '../ui/HomeDetails';
import { useCatBreed } from '../ui/CatBreedPicker';
import { ClassTasksNotice } from '../ui/ClassTasksNotice';
import { StreakReminder } from '../ui/StreakReminder';
import { NotificationInvite } from '../ui/NotificationSettings';
import { playFire } from '../lib/sound';
import { openPremiumSite, usePlan } from '../lib/premium';
import { fmtDate, t, tk, tn } from '../lib/i18n';

export function Dashboard() {
  const { profile } = useProfile();
  const q = useDashboard();
  const titles = useTitles();
  const premium = !!usePlan();
  const h = useHour();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<HomeDetailKind | null>(null);
  const breed = useCatBreed();
  if (q.isLoading || !q.data) return <div className="p-8"><Spinner /></div>;
  const { stats, summaries, reviewDue, mistakesDue, mistakesWaiting, exams } = q.data;
  const greeting = h < 12 ? t('Bom dia') : h < 18 ? t('Boa tarde') : t('Boa noite');
  const todayRaw = fmtDate(new Date(), { weekday: "long", day: "numeric", month: "long" });
  const today = todayRaw.charAt(0).toUpperCase() + todayRaw.slice(1);
  const todayItems = summaries.flatMap((s) => (s.status?.todayItems ?? []).map((i) => ({ ...i, summary: s })));
  const recs = recommendations(summaries, reviewDue);
  const goalPct = stats.minutesToday / Math.max(1, stats.dailyGoalMinutes);
  const monthGoalMin = (profile.monthlyGoalHours ?? DEFAULT_MONTHLY_GOAL_HOURS) * 60;
  const xpGoal = dailyXpGoal(stats.dailyGoalMinutes);

  return (
    <div>
      {/* O campo: saudação de um lado; do outro, o gatinho espiando por cima do que vem agora. */}
      <header className="sq-campo">
        <div className="mx-auto grid max-w-6xl gap-5 px-4 pt-6 sm:px-10 sm:pt-9 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-12">
          <div className="lg:self-center lg:pb-10">
            <div className="text-[15px] text-white/80">{today}</div>
            <h1 className="mt-1.5 text-[38px] font-extrabold leading-[0.98] tracking-[-0.025em] text-balance sm:text-[58px]">{greetingFor(titles.data, greeting, profile.name)}</h1>
            <p className="mt-3 max-w-md font-titulo text-[18px] font-medium leading-snug text-white/90 sm:text-[20px]">{subtitle(stats.minutesToday, stats.dailyGoalMinutes, todayItems.filter((i) => !i.done).length)}</p>
          </div>
          <PeekScene streak={stats.fire.count} breed={breed} className="-mb-9 max-w-[520px] max-lg:mx-auto sm:-mb-12">
            <NextUp todayItems={todayItems} summaries={summaries} />
          </PeekScene>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 pb-8 pt-16 sm:px-10 sm:pb-12 sm:pt-[84px]">
      {/* No celular vira 2x2 (antes os 4 números iam além da tela e ela mexia para o lado). Cada um abre a telinha com o detalhe. */}
      <div className="mb-8 grid grid-cols-2 gap-x-5 gap-y-6 sm:mb-12 lg:grid-cols-4 lg:gap-x-10">
        <FireStat fire={stats.fire} last7={stats.last7} onOpen={setDetail} />
        <StatButton label={t('Ver detalhes do XP de hoje')} title={t('A meta de XP do dia acompanha a sua meta de minutos.')} onClick={() => setDetail('xp')}>
          <Stat value={`${stats.xpToday} XP`} label={t('de {xp} hoje', { xp: xpGoal })} pct={stats.xpToday / xpGoal} />
        </StatButton>
        <StatButton label={t('Ver detalhes dos minutos de hoje')} onClick={() => setDetail('today')}>
          <Stat value={`${stats.minutesToday} min`} label={t('de {min} hoje', { min: stats.dailyGoalMinutes })} pct={stats.goalMetToday ? 1 : goalPct} />
        </StatButton>
        <StatButton label={t('Ver detalhes dos minutos do mês')} onClick={() => setDetail('month')}>
          <Stat value={fmtMin(stats.minutesMonth)} label={t('de {tempo} no mês', { tempo: fmtMin(monthGoalMin) })} pct={stats.minutesMonth / Math.max(1, monthGoalMin)} />
        </StatButton>
      </div>

      <StreakReminder fire={stats.fire} goalMetToday={stats.goalMetToday} />
      <ClassTasksNotice />
      <NotificationInvite />
      <MobileShortcuts reviewCount={reviewDue} />

      {summaries.length > 0 && (
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-14">
          <div className="space-y-12">
            <section>
              <SectionTitle action={(() => {
                if (!todayItems.length) return null;
                const planned = summaries.find((s) => s.plan);
                const label = t('{tempo} planejados', { tempo: fmtMin(todayItems.reduce((s, i) => s + i.minutes, 0)) });
                return planned
                  ? <Link to={`/trilha/${planned.track.id}/plano`} className="inline-flex items-center gap-1 text-[13px] text-ink-400 hover:text-ink-200 hover:underline">{label} <ChevronRight className="size-3.5" /></Link>
                  : <span className="text-[13px] text-ink-400">{label}</span>;
              })()}>{t('Plano de hoje')}</SectionTitle>
              {todayItems.length === 0 ? (
                <Link to={summaries.some((s) => s.plan) ? '/biblioteca' : `/trilha/${summaries[0]!.track.id}/plano`} className="flex items-center gap-3 border-y border-ink-700 py-4 text-[15px] text-ink-400 transition-colors hover:bg-ink-850">
                  <span className="flex-1">{summaries.some((s) => s.plan) ? t('Nada planejado para hoje. Aproveite para revisar ou adiantar uma lição.') : t('Crie um plano de estudos em uma trilha para receber metas diárias.')}</span>
                  <ChevronRight className="size-4 shrink-0 text-ink-500" />
                </Link>
              ) : (
                <ul className="divide-y divide-ink-700 border-y border-ink-700">
                  {todayItems.map((i) => (
                    <PlanItemRow key={i.summary.track.id + i.key} item={i} done={i.done} trackId={i.summary.track.id} planId={i.summary.plan!.stored.id} trackTitle={summaries.length > 1 ? i.summary.track.title : undefined} clickable />
                  ))}
                </ul>
              )}
            </section>

            <section>
              <SectionTitle action={<Link to="/biblioteca" className="text-[14px] font-medium text-brand-400 hover:underline">{t('Ver todas')}</Link>}>{t('Suas trilhas')}</SectionTitle>
              <div className="divide-y divide-ink-700 border-y border-ink-700">
                {summaries.map((s) => <TrackRow key={s.track.id} s={s} />)}
              </div>
            </section>
          </div>

          <div className="divide-y divide-ink-700 border-y border-ink-700">
            <ClickRow label={t('Abrir revisões')} onOpen={() => navigate('/revisar')}>
              <div className="font-titulo text-[17px] font-bold">{t('Revisões de hoje')}</div>
              <div className="mt-1 flex items-end justify-between gap-3">
                <div><span className="font-titulo text-[34px] font-extrabold leading-none tracking-[-0.02em]">{reviewDue}</span><span className="text-[15px] text-ink-400"> {reviewDue === 1 ? t('conceito') : t('conceitos')}</span></div>
                {reviewDue > 0 && <Link to="/revisar"><Button size="sm">{t('Revisar')}</Button></Link>}
              </div>
              {reviewDue === 0 && <div className="mt-2 text-[13px] text-ink-400">{t('Nada pendente agora.')}</div>}
            </ClickRow>

            <ClickRow label={t('Abrir revisão dos erros')} onOpen={() => navigate(premium ? '/praticar/erros?kind=mistakes' : '/premium')}>
              <div className="flex items-center gap-2 font-titulo text-[17px] font-bold">{t('Revisão dos erros')} {!premium && <span className="inline-flex items-center gap-1 text-[13px] font-medium text-ink-400"><Lock className="size-3" /> Premium</span>}</div>
              <div className="mt-1 flex items-end justify-between gap-3">
                <div><span className="font-titulo text-[34px] font-extrabold leading-none tracking-[-0.02em]">{mistakesDue}</span><span className="text-[15px] text-ink-400"> {mistakesDue === 1 ? t('questão') : t('questões')}</span></div>
                {premium
                  ? mistakesDue > 0 && <Link to="/praticar/erros?kind=mistakes"><Button size="sm">{t('Refazer')}</Button></Link>
                  : <Button size="sm" variant="secondary" onClick={() => void openPremiumSite()}><Crown className="size-3.5" /> {t('Torne-se Premium')}</Button>}
              </div>
              <div className="mt-2 text-[13px] text-ink-400">
                {!premium
                  ? t('No Premium, cada questão que você errou volta depois de alguns dias, até você acertar.')
                  : mistakesDue === 0 && mistakesWaiting === 0 ? t('Nenhum erro pendente.') : mistakesWaiting > 0 ? tn(mistakesWaiting, '{n} volta nos próximos dias. Cada questão volta até você acertar.', '{n} voltam nos próximos dias. Cada questão volta até você acertar.') : t('Cada questão volta até você acertar.')}
              </div>
            </ClickRow>

            <ClickRow label={t('Abrir provas')} onOpen={() => navigate('/provas')}>
              <div className="flex items-baseline justify-between"><span className="font-titulo text-[17px] font-bold">{t('Próximas provas')}</span><Link to="/provas" className="text-[13px] font-medium text-brand-400 hover:underline">{t('Gerenciar')}</Link></div>
              {exams.length === 0 ? (
                <p className="mt-2 text-[15px] text-ink-300">{t('Nenhuma prova cadastrada.')}</p>
              ) : (
                <ul className="mt-2 space-y-3">
                  {exams.slice(0, 3).map((e) => {
                    const days = diffDays(localDayKey(new Date()), e.date);
                    return (
                      <li key={e.id}>
                        <div className="truncate text-[15px] font-semibold">{e.name}</div>
                        <div className="text-[13px] text-ink-400">
                          {fmtDate(e.date, { weekday: 'short', day: 'numeric', month: 'short' })}{e.time ? ` · ${e.time}` : ''} · <span className={cx(days <= 3 && 'font-semibold text-danger-400')}>{days === 0 ? t('hoje') : days === 1 ? t('amanhã') : t('em {n} dias', { n: days })}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </ClickRow>

            {recs.length > 0 && (
              <ClickRow label={t('Abrir a primeira sugestão')} onOpen={() => navigate(recs.find((r) => r.link)?.link?.to ?? '/biblioteca')}>
                <div className="font-titulo text-[17px] font-bold">{t('Sugestões')}</div>
                <ul className="mt-2 space-y-3">
                  {recs.map((r, i) => (
                    <li key={i} className="text-[14px]">
                      <div className="text-ink-200">{r.text}</div>
                      {r.link && <Link to={r.link.to} className="mt-1 inline-flex items-center gap-1 text-[13px] font-medium text-brand-400 hover:underline">{r.link.label} <ArrowRight className="size-3" /></Link>}
                    </li>
                  ))}
                </ul>
              </ClickRow>
            )}

            <ClickRow label={t('Ver detalhes dos últimos 7 dias')} onOpen={() => setDetail('week')}>
              <div className="flex items-baseline justify-between text-[13px] text-ink-400"><span className="inline-flex items-center gap-1.5 font-titulo text-[17px] font-bold text-ink-100">{t('Últimos 7 dias')} {!premium && <Lock className="size-3" />}</span><span>{t('{n} de 7 metas', { n: stats.last7.filter((d) => d.minutes >= stats.dailyGoalMinutes).length })}</span></div>
              <div className="mt-4 flex h-24 items-end gap-2">
                {stats.last7.map((d) => (
                  <div key={d.date} className="flex h-full flex-1 flex-col items-center gap-1.5">
                    <div className="flex w-full flex-1 items-end">
                      <div title={`${d.minutes} min`} className={cx('w-full rounded-[4px]', d.minutes >= stats.dailyGoalMinutes ? 'bg-brand-500' : d.minutes > 0 ? 'bg-ink-500' : 'bg-ink-700')} style={{ height: `${Math.max(6, Math.min(100, (d.minutes / Math.max(stats.dailyGoalMinutes, 1)) * 80))}%` }} />
                    </div>
                    <span className="text-xs text-ink-400">{fmtDate(d.date, { weekday: 'narrow' })}</span>
                  </div>
                ))}
              </div>
            </ClickRow>
          </div>
        </div>
      )}

      </div>

      <HomeDetailSheet kind={detail} premium={premium} onClose={() => setDetail(null)} stats={{
        fire: stats.fire, xpToday: stats.xpToday, xpGoal, minutesToday: stats.minutesToday, dailyGoalMinutes: stats.dailyGoalMinutes,
        minutesMonth: stats.minutesMonth, monthGoalMinutes: monthGoalMin, minutesByDay: stats.minutesByDay, restWeekdays: profile.restWeekdays ?? [],
      }} />
    </div>
  );
}

/** O que fazer agora, na folha do gatinho: a próxima atividade do plano, a próxima etapa da trilha ou, sem trilha, por onde começar. */
function NextUp({ todayItems, summaries }: { todayItems: (PlanItem & { done: boolean; summary: TrackSummary })[]; summaries: TrackSummary[] }) {
  const planned = todayItems.find((i) => !i.done);
  const open = summaries.find((s) => s.next);
  const now = planned
    ? { title: planned.title, minutes: planned.minutes, track: planned.summary.track.title, to: planItemLink(planned, planned.summary.track.id, planned.summary.plan!.stored.id) }
    : open?.next ? { title: open.next.title, minutes: open.next.minutes, track: open.track.title, to: `/licao/${open.next.id}` } : null;
  if (now)
    return (
      <>
        <div className="text-[15px] text-ink-400">{t('Continue daqui')}</div>
        <h2 className="mt-0.5 line-clamp-2 text-[27px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[31px]"><MathText>{now.title}</MathText></h2>
        <div className="mt-1.5 truncate text-[15px] text-ink-400">{now.track}, {now.minutes} min</div>
        <Link to={now.to} className="mt-4 block sm:inline-block"><Button size="lg" className="w-full sm:w-auto sm:px-9">{t('Começar')}</Button></Link>
      </>
    );
  return (
    <>
      <h2 className="text-[27px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[31px]">{t('O que você quer estudar?')}</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-300">{summaries.length ? t('Você terminou suas trilhas. Escolha outro tema ou importe um material.') : t('Escolha um tema, importe seu material ou entre numa turma.')}</p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Link to="/estudar"><Button size="lg" className="w-full sm:w-auto">{t('Escolher um tema')}</Button></Link>
        <Link to="/importar"><Button size="lg" variant="secondary" className="w-full sm:w-auto">{t('Importar material')}</Button></Link>
      </div>
    </>
  );
}

/** Número do topo do Início que abre a telinha de detalhe. */
function StatButton({ label, title, onClick, children }: { label: string; title?: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={title ?? label}
      className="-m-2 block self-start rounded-lg p-2 text-left transition-colors hover:bg-ink-850 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-brand-500">
      {children}
    </button>
  );
}

/**
 * Linha do Início que abre uma tela ao tocar em qualquer parte dela, mesmo vazia.
 * Botões e links de dentro continuam fazendo a própria coisa.
 */
function ClickRow({ label, onOpen, children }: { label: string; onOpen: () => void; children: React.ReactNode }) {
  const inner = (e: React.SyntheticEvent) => !!(e.target as HTMLElement).closest('a, button');
  return (
    <div role="link" tabIndex={0} aria-label={label} className="cursor-pointer py-5 transition-colors hover:bg-ink-850 focus-visible:outline-2 focus-visible:outline-brand-500"
      onClick={(e) => { if (!inner(e)) onOpen(); }}
      onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !inner(e)) { e.preventDefault(); onOpen(); } }}>
      {children}
    </div>
  );
}

/** Hora atual, atualizada a cada minuto: com o app aberto por horas, a saudação trocava só ao sair e voltar do Início. */
function useHour() {
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const id = setInterval(() => setHour(new Date().getHours()), 60_000);
    return () => clearInterval(id);
  }, []);
  return hour;
}

function Stat({ value, label, pct }: { value: React.ReactNode; label: string; pct: number }) {
  return (
    <>
      <div className="font-titulo text-[28px] font-extrabold leading-none tracking-[-0.02em] sm:text-[34px]">{value}</div>
      <div className="mt-1.5 text-[14px] text-ink-400">{label}</div>
      <Progress value={pct} color={pct >= 1 ? 'xp' : 'brand'} className="mt-2.5" />
    </>
  );
}

function subtitle(today: number, goal: number, pending: number) {
  if (today >= goal) return t('Meta de hoje cumprida. Ótimo trabalho!');
  if (pending) return tn(pending, 'Você tem {n} atividade planejada para hoje.', 'Você tem {n} atividades planejadas para hoje.');
  return today ? t('Faltam {min} min para a meta de hoje.', { min: goal - today }) : t('Vamos estudar um pouco hoje?');
}

const KIND_META: Record<PlanItem['kind'], { label: string; icon: React.ReactNode }> = {
  learn: { label: tk('Lição'), icon: <BookOpen className="size-4 text-brand-400" /> },
  practice: { label: tk('Exercícios'), icon: <Target className="size-4 text-brand-400" /> },
  reinforce: { label: tk('Reforço'), icon: <Target className="size-4 text-xp-400" /> },
  review: { label: tk('Revisão'), icon: <RotateCcw className="size-4 text-info-400" /> },
  boss: { label: tk('Desafio'), icon: <Swords className="size-4 text-boss-400" /> },
  final_review: { label: tk('Revisão geral'), icon: <RotateCcw className="size-4 text-info-400" /> },
  mock_exam: { label: tk('Simulado'), icon: <CalendarClock className="size-4 text-xp-400" /> },
};

export function planItemLink(item: PlanItem, trackId: string, planId: string): string {
  const q = `?plan=${planId}&item=${encodeURIComponent(item.key)}`;
  switch (item.kind) {
    case 'learn':
    case 'boss':
      return `/licao/${item.lessonId}${q}`;
    case 'practice':
    case 'reinforce':
    case 'review':
      return `/praticar/unidade${q}&unit=${item.unitId}&track=${trackId}&kind=${item.kind}`;
    case 'final_review':
      return `/praticar/trilha${q}&track=${trackId}&kind=final_review`;
    case 'mock_exam':
      return `/provas?novo=1&track=${trackId}${q.replace('?', '&')}`;
  }
}

export function PlanItemRow({ item, done, trackId, planId, trackTitle, clickable }: { item: PlanItem; done: boolean; trackId: string; planId: string; trackTitle?: string; clickable?: boolean }) {
  const meta = KIND_META[item.kind];
  const navigate = useNavigate();
  // No Início a linha toda abre a atividade (ou a trilha, se ela já foi feita); o botão Começar continua igual.
  const open = () => navigate(done ? `/trilha/${trackId}` : planItemLink(item, trackId, planId));
  const rowProps = clickable ? {
    role: 'link', tabIndex: 0, onClick: (e: React.MouseEvent) => { if (!(e.target as HTMLElement).closest('a, button')) open(); },
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' && !(e.target as HTMLElement).closest('a, button')) open(); },
  } : {};
  return (
    <li {...rowProps} className={cx('flex items-center gap-3.5 px-1 py-3.5', clickable && 'cursor-pointer transition-colors hover:bg-ink-850 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500')}>
      {done ? <CheckCircle2 className="size-[22px] shrink-0 fill-brand-500 text-ink-850" /> : <Circle className="size-[22px] shrink-0 text-ink-500" strokeWidth={1.5} />}
      <div className="min-w-0 flex-1">
        <div className={cx('truncate text-[15px] font-medium', done && 'text-ink-400')}>
          <MathText>{item.title}</MathText>
          {item.part && <span className="ml-1.5 text-xs text-ink-400">{t('(parte {n})', { n: item.part.index })}</span>}
        </div>
        <div className="mt-0.5 text-[13px] text-ink-400">{t(meta.label)} · {item.minutes} min{trackTitle ? ` · ${trackTitle}` : ''}</div>
      </div>
      {!done && (
        <Link to={planItemLink(item, trackId, planId)}>
          <Button size="sm" variant={item.kind === 'boss' ? 'boss' : 'secondary'} className={item.kind === 'boss' ? '' : 'bg-brand-500/12 text-brand-300 hover:bg-brand-500/20'}>{t('Começar')}</Button>
        </Link>
      )}
    </li>
  );
}

function TrackRow({ s }: { s: TrackSummary }) {
  const pct = s.lessons ? s.completed / s.lessons : 0;
  return (
    <Link to={`/trilha/${s.track.id}`} className="block py-4 transition-colors hover:bg-ink-850">
      <div className="flex items-baseline justify-between gap-4">
        <div className="min-w-0 truncate font-titulo text-[20px] font-bold tracking-[-0.01em]">{s.track.title}</div>
        <span className="font-titulo text-[17px] font-bold tabular-nums text-ink-300">{Math.round(pct * 100)}%</span>
      </div>
      <Progress value={pct} className="mt-2.5" />
      <div className="mt-2 text-[14px] text-ink-400">{t('{feitas} de {total} etapas · domínio {nivel}', { feitas: s.completed, total: s.lessons, nivel: t(masteryLabel(s.mastery)).toLowerCase() })}</div>
      {s.status && (
        <div className="mt-0.5 text-[14px] text-ink-400">
          {tn(s.status.daysLeft, '{n} dia restante', '{n} dias restantes')}
          {s.status.forecast.date && ` · ${t('termina por volta de {data}', { data: fmtDate(s.status.forecast.date, { day: 'numeric', month: 'short' }) })}`}
          {s.status.overdue > 0 && <span className="font-medium text-danger-400"> · {tn(s.status.overdue, '{n} atrasada', '{n} atrasadas')}</span>}
        </div>
      )}
    </Link>
  );
}

function recommendations(summaries: TrackSummary[], reviewDue: number) {
  const out: { text: string; link?: { to: string; label: string } }[] = [];
  for (const s of summaries) {
    if (s.status?.needsReplan)
      out.push({ text: t('"{trilha}": há atividades atrasadas que não cabem no prazo atual.', { trilha: s.track.title }), link: { to: `/trilha/${s.track.id}/plano`, label: t('Reorganizar plano') } });
    // Um convite por vez: com várias trilhas sem plano, a mesma frase aparecia quatro vezes.
    if (!s.plan && s.completed < s.lessons && !out.some((x) => x.link?.label === t('Criar plano')))
      out.push({ text: t('Quer terminar "{trilha}" até quando? Monte um plano.', { trilha: s.track.title }), link: { to: `/trilha/${s.track.id}/plano`, label: t('Criar plano') } });
  }
  if (reviewDue >= 5) out.push({ text: t('Revisar agora ajuda a fixar o que você aprendeu antes de esquecer.'), link: { to: '/revisar', label: t('Fazer revisão') } });
  return out.slice(0, 4);
}

/** Ofensiva (foguinho): dias de estudo seguidos, que só zera no 3º dia sem estudar. */
function FireStat({ fire, last7, onOpen }: { fire: { count: number; missed: number; daysLeft: number }; last7: { date: string; minutes: number }[]; onOpen: (k: HomeDetailKind) => void }) {
  const hint = fire.count === 0 ? t('estude hoje para acender')
    : fire.missed === 0 ? (fire.daysLeft >= 3 ? t('de ofensiva') : t('de ofensiva · estude hoje'))
    : fire.daysLeft === 0 ? t('de ofensiva · estude hoje para não perder')
    : tn(fire.daysLeft, 'de ofensiva · estude em até {n} dia', 'de ofensiva · estude em até {n} dias');
  const justLit = useFireLit(fire.count);
  return (
    <div>
      <button type="button" onClick={() => onOpen('fire')} aria-label={t('Ver detalhes da ofensiva')}
        title={t('A ofensiva conta os dias em que você estudou. Ela só zera se você ficar 3 dias seguidos sem estudar.')}
        className="-m-2 block rounded-lg p-2 text-left transition-colors hover:bg-ink-850 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-brand-500">
        <div className="flex items-center gap-2 font-titulo text-[28px] font-extrabold leading-none tabular-nums tracking-[-0.02em] sm:text-[34px]">
          <span aria-hidden className="relative text-[0.8em]">
            {justLit && <span className="sq-fire-burst" />}
            <span className={cx(justLit && 'sq-fire-lit', fire.count === 0 && 'grayscale opacity-50')}>🔥</span>
          </span>
          {tn(fire.count, '{n} dia', '{n} dias')}
        </div>
        <div className="mt-1.5 text-[14px] text-ink-400">{justLit ? (fire.count === 1 ? t('a ofensiva acendeu!') : t('mais um dia de ofensiva!')) : hint}</div>
        {/* Os 7 últimos dias: bolinha pintada = dia em que estudou. */}
        <div aria-hidden className="mt-2.5 flex gap-1.5">{last7.map((d) => <span key={d.date} className="sq-dia" data-feito={d.minutes > 0} title={`${d.minutes} min`} />)}</div>
      </button>
      <button type="button" onClick={() => onOpen('cat')} className="mt-2 text-[14px] font-medium text-brand-400 hover:underline">{t('Personalizar o gatinho')}</button>
    </div>
  );
}

const FIRE_SEEN = 'sq-fogo-visto';
let litFor: number | null = null;
/** true quando a ofensiva subiu desde a última vez que o aluno viu o início: hora da animação e do som. */
function useFireLit(count: number) {
  const [lit, setLit] = useState(false);
  useEffect(() => {
    let seen = 0;
    try { seen = Number(localStorage.getItem(FIRE_SEEN) ?? '0') || 0; } catch { /* sem armazenamento */ }
    const fresh = count > seen;
    if (fresh || litFor === count) {
      if (fresh) {
        litFor = count;
        playFire();
      }
      try { localStorage.setItem(FIRE_SEEN, String(count)); } catch { /* sem armazenamento */ }
      setLit(true);
      const timer = setTimeout(() => { setLit(false); litFor = null; }, 4000);
      return () => clearTimeout(timer);
    }
    try { localStorage.setItem(FIRE_SEEN, String(count)); } catch { /* sem armazenamento */ }
  }, [count]);
  return lit;
}

/** Celular: atalhos grandes no Início (o que antes ficava escondido na aba "Mais"). */
function MobileShortcuts({ reviewCount }: { reviewCount: number }) {
  const items = [
    { to: '/estudar', label: t('Estudar um tema'), icon: Search },
    { to: '/enem', label: t('Simulado ENEM'), icon: ClipboardCheck },
    { to: '/redacao', label: t('Redação ENEM'), icon: PenLine },
    { to: '/provas', label: t('Provas'), icon: CalendarCheck },
    { to: '/revisar', label: reviewCount > 0 ? t('Revisar · {n}', { n: reviewCount }) : t('Revisar'), icon: RotateCcw },
  ];
  return (
    <nav aria-label={t('Atalhos')} className="mb-10 divide-y divide-ink-700 border-y border-ink-700 md:hidden">
      {items.map((n) => (
        <Link key={n.to} to={n.to} className="flex min-h-[52px] items-center gap-3.5 font-titulo text-[18px] font-bold transition-colors active:bg-ink-850">
          <n.icon className="size-[22px] shrink-0 text-brand-400" strokeWidth={2.2} /> <span className="flex-1">{n.label}</span> <ChevronRight className="size-5 text-ink-500" />
        </Link>
      ))}
    </nav>
  );
}
