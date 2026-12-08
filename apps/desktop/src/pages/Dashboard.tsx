import { Link } from 'react-router';
import { AlertTriangle, ArrowRight, BookOpen, CalendarClock, CheckCircle2, Circle, Flame, RotateCcw, Sparkles, Swords, Target, Upload, Zap } from 'lucide-react';
import { diffDays, fmtMin, localDayKey, masteryLabel, type PlanItem } from '@sq/core';
import { useDashboard, type TrackSummary } from '../lib/queries';
import { useProfile } from '../lib/settings';
import { Badge, Button, Card, Empty, Progress, Ring, SectionTitle, Spinner, cx } from '../ui/kit';

export function Dashboard() {
  const { profile } = useProfile();
  const q = useDashboard();
  if (q.isLoading || !q.data) return <div className="p-8"><Spinner /></div>;
  const { stats, summaries, reviewDue, exams } = q.data;
  const greeting = new Date().getHours() < 12 ? 'Bom dia' : new Date().getHours() < 18 ? 'Boa tarde' : 'Boa noite';
  const todayItems = summaries.flatMap((s) => (s.status?.todayItems ?? []).map((i) => ({ ...i, summary: s })));
  const recs = recommendations(summaries, reviewDue);

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <header className="mb-8 flex items-end justify-between gap-6">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight">{greeting}{profile.name ? `, ${profile.name}` : ''}.</h1>
          <p className="mt-1 text-ink-400">{subtitle(stats.minutesToday, stats.dailyGoalMinutes, todayItems.filter((i) => !i.done).length)}</p>
        </div>
        <div className="flex items-center gap-6">
          <Stat icon={<Flame className="size-5 text-xp-400" />} value={stats.streak} label={stats.streak === 1 ? 'dia seguido' : 'dias seguidos'} />
          <Stat icon={<Zap className="size-5 text-xp-400" />} value={stats.xpToday} label="XP hoje" />
          <Ring value={stats.minutesToday / Math.max(1, stats.dailyGoalMinutes)} size={64} stroke={7} color={stats.goalMetToday ? 'var(--color-xp-400)' : undefined}>
            <span className="text-[11px] leading-tight text-center">{stats.minutesToday}<br /><span className="text-ink-400">/{stats.dailyGoalMinutes}m</span></span>
          </Ring>
        </div>
      </header>

      {summaries.length === 0 ? (
        <Empty
          icon={<Upload className="size-10" />}
          title="Comece importando um material"
          action={<Link to="/importar"><Button size="lg"><Upload className="size-4" /> Importar apostila, PDF ou slides</Button></Link>}
        >
          O Study Quest lê seu material (PDF, Word, PowerPoint, anotações ou fotos), identifica os assuntos e monta uma trilha de estudo com lições, exercícios e revisões.
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-6">
            <Card>
              <SectionTitle action={<span className="text-xs text-ink-400">{fmtMin(todayItems.reduce((s, i) => s + i.minutes, 0))} planejados</span>}>Plano de hoje</SectionTitle>
              {todayItems.length === 0 ? (
                <p className="text-sm text-ink-400">
                  {summaries.some((s) => s.plan) ? 'Nada planejado para hoje. Aproveite para revisar ou adiantar uma lição.' : 'Crie um plano de estudos em uma trilha para receber metas diárias.'}
                </p>
              ) : (
                <ul className="divide-y divide-ink-700/60">
                  {todayItems.map((i) => (
                    <PlanItemRow key={i.summary.track.id + i.key} item={i} done={i.done} trackId={i.summary.track.id} planId={i.summary.plan!.stored.id} trackTitle={summaries.length > 1 ? i.summary.track.title : undefined} />
                  ))}
                </ul>
              )}
            </Card>

            <div>
              <SectionTitle action={<Link to="/biblioteca" className="text-xs font-semibold text-ink-300 hover:text-ink-100">Ver biblioteca</Link>}>Suas trilhas</SectionTitle>
              <div className="grid gap-3 md:grid-cols-2">
                {summaries.map((s) => <TrackCard key={s.track.id} s={s} />)}
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <Card className={cx(reviewDue > 0 && 'border-info-400/30')}>
              <div className="flex items-center gap-3">
                <div className="grid size-10 place-items-center rounded-xl bg-info-400/15 text-info-400"><RotateCcw className="size-5" /></div>
                <div className="flex-1">
                  <div className="font-semibold">Revisões</div>
                  <div className="text-sm text-ink-400">{reviewDue ? `${reviewDue} conceito(s) para revisar` : 'Nada pendente agora'}</div>
                </div>
                {reviewDue > 0 && <Link to="/revisar"><Button size="sm">Revisar</Button></Link>}
              </div>
            </Card>

            <Card>
              <SectionTitle action={<Link to="/provas" className="text-xs font-semibold text-ink-300 hover:text-ink-100">Gerenciar</Link>}>Próximas provas</SectionTitle>
              {exams.length === 0 ? (
                <p className="text-sm text-ink-400">Nenhuma prova cadastrada.</p>
              ) : (
                <ul className="space-y-3">
                  {exams.slice(0, 4).map((e) => {
                    const days = diffDays(localDayKey(new Date()), e.date);
                    return (
                      <li key={e.id} className="flex items-center gap-3">
                        <div className={cx('grid size-11 shrink-0 place-items-center rounded-xl text-center leading-none', days <= 3 ? 'bg-danger-500/15 text-danger-400' : 'bg-ink-700 text-ink-200')}>
                          <span className="text-base font-bold">{days}</span>
                          <span className="text-[9px] uppercase">{days === 1 ? 'dia' : 'dias'}</span>
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold">{e.name}</div>
                          <div className="text-xs text-ink-400">{new Date(e.date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })}{e.time ? ` · ${e.time}` : ''}</div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            {recs.length > 0 && (
              <Card>
                <SectionTitle>Recomendações</SectionTitle>
                <ul className="space-y-3">
                  {recs.map((r, i) => (
                    <li key={i} className="flex gap-3 text-sm">
                      <span className="mt-0.5 shrink-0">{r.icon}</span>
                      <div>
                        <div className="text-ink-200">{r.text}</div>
                        {r.link && <Link to={r.link.to} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-300 hover:text-brand-400">{r.link.label} <ArrowRight className="size-3" /></Link>}
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            <Card>
              <SectionTitle>Últimos 7 dias</SectionTitle>
              <div className="flex h-24 items-end gap-2">
                {stats.last7.map((d) => (
                  <div key={d.date} className="flex flex-1 flex-col items-center gap-1.5">
                    <div className="flex w-full flex-1 items-end">
                      <div title={`${d.minutes} min`} className={cx('w-full rounded-md', d.minutes >= stats.dailyGoalMinutes ? 'bg-xp-400' : d.minutes > 0 ? 'bg-brand-500/70' : 'bg-ink-700')} style={{ height: `${Math.max(6, Math.min(100, (d.minutes / Math.max(stats.dailyGoalMinutes, 1)) * 70))}%` }} />
                    </div>
                    <span className="text-[10px] text-ink-400">{new Date(d.date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'narrow' })}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ icon, value, label }: { icon: React.ReactNode; value: number; label: string }) {
  return (
    <div className="flex items-center gap-2">
      {icon}
      <div className="leading-tight">
        <div className="text-lg font-bold">{value}</div>
        <div className="text-[11px] text-ink-400">{label}</div>
      </div>
    </div>
  );
}

function subtitle(today: number, goal: number, pending: number) {
  if (today >= goal) return 'Meta de hoje cumprida. Ótimo trabalho!';
  if (pending) return `Você tem ${pending} atividade(s) planejada(s) para hoje.`;
  return today ? `Faltam ${goal - today} min para a meta de hoje.` : 'Vamos estudar um pouco hoje?';
}

const KIND_META: Record<PlanItem['kind'], { label: string; icon: React.ReactNode }> = {
  learn: { label: 'Lição', icon: <BookOpen className="size-4 text-brand-400" /> },
  practice: { label: 'Exercícios', icon: <Target className="size-4 text-brand-400" /> },
  reinforce: { label: 'Reforço', icon: <Target className="size-4 text-xp-400" /> },
  review: { label: 'Revisão', icon: <RotateCcw className="size-4 text-info-400" /> },
  boss: { label: 'Desafio', icon: <Swords className="size-4 text-boss-400" /> },
  final_review: { label: 'Revisão geral', icon: <RotateCcw className="size-4 text-info-400" /> },
  mock_exam: { label: 'Simulado', icon: <CalendarClock className="size-4 text-xp-400" /> },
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

export function PlanItemRow({ item, done, trackId, planId, trackTitle }: { item: PlanItem; done: boolean; trackId: string; planId: string; trackTitle?: string }) {
  const meta = KIND_META[item.kind];
  return (
    <li className="flex items-center gap-3 py-2.5">
      {done ? <CheckCircle2 className="size-5 shrink-0 text-brand-400" /> : <Circle className="size-5 shrink-0 text-ink-500" />}
      <span className="shrink-0">{meta.icon}</span>
      <div className="min-w-0 flex-1">
        <div className={cx('truncate text-sm font-medium', done && 'text-ink-400 line-through')}>
          {item.title}
          {item.part && <span className="ml-1.5 text-xs text-ink-400">(parte {item.part.index})</span>}
        </div>
        <div className="text-xs text-ink-400">{meta.label} · {item.minutes} min{trackTitle ? ` · ${trackTitle}` : ''}</div>
      </div>
      {!done && (
        <Link to={planItemLink(item, trackId, planId)}>
          <Button size="sm" variant={item.kind === 'boss' ? 'boss' : 'secondary'}>Começar</Button>
        </Link>
      )}
    </li>
  );
}

function TrackCard({ s }: { s: TrackSummary }) {
  const pct = s.lessons ? s.completed / s.lessons : 0;
  return (
    <Link to={`/trilha/${s.track.id}`} className="group block">
      <Card className="h-full transition-colors group-hover:border-ink-500">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate font-semibold">{s.track.title}</div>
            <div className="mt-0.5 text-xs text-ink-400">{s.completed}/{s.lessons} etapas · domínio: {masteryLabel(s.mastery)}</div>
          </div>
          <Ring value={pct} size={42} stroke={5}><span className="text-[10px]">{Math.round(pct * 100)}%</span></Ring>
        </div>
        {s.status && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            <Badge tone="neutral">{s.status.daysLeft} dia(s) restantes</Badge>
            {s.status.forecast.date && <Badge tone="info">previsão: {new Date(s.status.forecast.date + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</Badge>}
            {s.status.overdue > 0 && <Badge tone="danger">{s.status.overdue} atrasada(s)</Badge>}
          </div>
        )}
        {s.needsContent > 0 && <div className="mt-3 text-xs text-ink-400"><Sparkles className="mr-1 inline size-3" />{s.needsContent} lição(ões) usam só o texto do material</div>}
      </Card>
    </Link>
  );
}

function recommendations(summaries: TrackSummary[], reviewDue: number) {
  const out: { icon: React.ReactNode; text: string; link?: { to: string; label: string } }[] = [];
  for (const s of summaries) {
    if (s.status?.needsReplan)
      out.push({ icon: <AlertTriangle className="size-4 text-danger-400" />, text: `"${s.track.title}": há atividades atrasadas que não cabem no prazo atual.`, link: { to: `/trilha/${s.track.id}/plano`, label: 'Reorganizar plano' } });
    if (!s.plan && s.completed < s.lessons)
      out.push({ icon: <Target className="size-4 text-brand-400" />, text: `Defina prazo e disponibilidade para "${s.track.title}".`, link: { to: `/trilha/${s.track.id}/plano`, label: 'Criar plano' } });
  }
  if (reviewDue >= 5) out.push({ icon: <RotateCcw className="size-4 text-info-400" />, text: 'Revisar agora ajuda a fixar o que você aprendeu antes de esquecer.', link: { to: '/revisar', label: 'Fazer revisão' } });
  return out.slice(0, 4);
}
