import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, CalendarDays, CheckCircle2, Info, RefreshCw, Settings2 } from 'lucide-react';
import { addDaysKey, diffDays, fmtMin, localDayKey, masteryLabel, type CurrentLevel, type MasteryTarget, type SessionStyle, type StudyPlan } from '@sq/core';
import { useApp } from '../lib/app';
import { createOrUpdatePlan, isItemDone, loadPlan, planStatus, previewPlan, replanFromToday, type PlanSettings } from '../lib/plan';
import { useTrackView } from '../lib/queries';
import { Button, Card, Field, Input, Progress, Ring, SectionTitle, Spinner, cx, useToast } from '../ui/kit';
import { PlanItemRow } from './Dashboard';
import { WEEKDAYS } from './Onboarding';
import { coreText } from '../lib/coreText';
import { fmtDate as fmtDay, t, tn } from '../lib/i18n';

export function PlanPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { repo } = useApp();
  const plan = useQuery({ queryKey: ['plan', id], queryFn: () => loadPlan(repo, id!) });
  const [editing, setEditing] = useState(false);
  if (plan.isLoading) return <div className="p-8"><Spinner /></div>;
  const showForm = editing || !plan.data;
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-8 sm:py-8">
      <Link to={`/trilha/${id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-400 hover:text-ink-100"><ArrowLeft className="size-4" /> {t('Trilha')}</Link>
      {showForm ? (
        <PlanForm trackId={id!} initial={plan.data?.settings} presetExamId={params.get('prova')} isNew={params.has('novo') || !plan.data} onSaved={() => setEditing(false)} onCancel={plan.data ? () => setEditing(false) : undefined} />
      ) : (
        <PlanView trackId={id!} onEdit={() => setEditing(true)} />
      )}
    </div>
  );
}

type GoalKind = 'duration' | 'deadline' | 'exam';

function defaultSettings(): PlanSettings {
  const today = localDayKey(new Date());
  return {
    startDate: today,
    endDate: addDaysKey(today, 13),
    minutesPerDay: 60,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    sessionStyle: 'short',
    currentLevel: 'basic',
    target: 'proficient',
    goal: { kind: 'duration', label: t('Aprender em 2 semanas') },
  };
}

function PlanForm({ trackId, initial, presetExamId, isNew, onSaved, onCancel }: { trackId: string; initial?: PlanSettings; presetExamId?: string | null; isNew: boolean; onSaved: () => void; onCancel?: () => void }) {
  const { repo, study } = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const exams = useQuery({ queryKey: ['exams'], queryFn: () => repo.listExams() });
  const [s, setS] = useState<PlanSettings>(() => (initial ? { ...initial, startDate: localDayKey(new Date()) > initial.startDate ? localDayKey(new Date()) : initial.startDate } : defaultSettings()));
  const [goalKind, setGoalKind] = useState<GoalKind>(initial?.goal.kind ?? 'duration');
  const [weeks, setWeeks] = useState(() => Math.max(1, Math.round((diffDays(s.startDate, s.endDate) + 1) / 7)));
  const [days, setDays] = useState(() => diffDays(s.startDate, s.endDate) + 1);
  const [durUnit, setDurUnit] = useState<'weeks' | 'days'>('weeks');
  // Vindo de "Estudar pra essa prova": o objetivo já começa como "Tenho uma prova", com a prova escolhida.
  useEffect(() => {
    const ex = presetExamId && !initial ? exams.data?.find((x) => x.id === presetExamId) : undefined;
    if (!ex || ex.date <= s.startDate) return;
    setGoalKind('exam');
    setS((x) => ({ ...x, examId: ex.id, examDate: ex.date }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetExamId, exams.data]);

  // Derive endDate / examDate from the chosen goal.
  const effective: PlanSettings = useMemo(() => {
    const base = { ...s };
    if (goalKind === 'duration') {
      const n = durUnit === 'weeks' ? weeks * 7 : days;
      base.endDate = addDaysKey(s.startDate, Math.max(1, n) - 1);
      base.examDate = undefined;
      base.goal = { kind: 'duration', label: durUnit === 'weeks' ? tn(weeks, 'Aprender em {n} semana', 'Aprender em {n} semanas') : tn(days, 'Estudar durante {n} dia', 'Estudar durante {n} dias') };
    } else if (goalKind === 'deadline') {
      base.examDate = undefined;
      base.goal = { kind: 'deadline', label: t('Concluir até {data}', { data: fmtDate(base.endDate) }) };
    } else {
      base.examDate = base.examDate ?? addDaysKey(s.startDate, 7);
      base.endDate = addDaysKey(base.examDate, -1);
      base.goal = { kind: 'exam', label: t('Prova em {data}', { data: fmtDate(base.examDate) }) };
    }
    return base;
  }, [s, goalKind, weeks, days, durUnit]);

  const preview = useQuery({ queryKey: ['plan-preview', trackId, effective], queryFn: () => previewPlan(study, trackId, effective), placeholderData: (p) => p });
  const save = useMutation({
    mutationFn: async () => createOrUpdatePlan(repo, study, trackId, effective, await repo.getActivePlan(trackId)),
    onSuccess: () => {
      void qc.invalidateQueries();
      toast(t('Plano salvo! Suas metas diárias aparecem na tela inicial.'));
      onSaved();
    },
  });
  const set = <K extends keyof PlanSettings>(k: K, v: PlanSettings[K]) => setS((x) => ({ ...x, [k]: v }));
  const totalDays = diffDays(effective.startDate, effective.examDate ? addDaysKey(effective.examDate, -1) : effective.endDate) + 1;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-5">
        <div>
          <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{isNew ? t('Defina seu ritmo') : t('Editar metas')}</h1>
          <p className="mt-2 max-w-2xl text-[16px] leading-relaxed text-ink-400">{t('O cronograma considera a dificuldade e a importância de cada unidade — não apenas o número de páginas.')}</p>
        </div>
        <Card className="space-y-5">
          <Field group label={t('Qual é o seu objetivo?')}>
            <div className="grid gap-2 sm:grid-cols-3">
              {([['duration', t('Aprender em um período')], ['deadline', t('Terminar até uma data')], ['exam', t('Tenho uma prova')]] as [GoalKind, string][]).map(([k, l]) => (
                <Chip key={k} active={goalKind === k} onClick={() => setGoalKind(k)}>{l}</Chip>
              ))}
            </div>
          </Field>
          {goalKind === 'duration' && (
            <div className="flex items-end gap-3">
              <Field label={t('Duração')} className="w-32">
                <Input type="number" min={1} max={durUnit === 'weeks' ? 52 : 365} value={durUnit === 'weeks' ? weeks : days} onChange={(e) => (durUnit === 'weeks' ? setWeeks(clampInt(e.target.value, 1, 52)) : setDays(clampInt(e.target.value, 1, 365)))} />
              </Field>
              <div className="flex gap-1 pb-0.5">
                <Chip active={durUnit === 'weeks'} onClick={() => setDurUnit('weeks')}>{t('semanas')}</Chip>
                <Chip active={durUnit === 'days'} onClick={() => setDurUnit('days')}>{t('dias')}</Chip>
              </div>
            </div>
          )}
          {goalKind === 'deadline' && (
            <Field label={t('Data limite')} className="max-w-xs"><Input type="date" min={s.startDate} value={s.endDate} onChange={(e) => e.target.value && set('endDate', e.target.value)} /></Field>
          )}
          {goalKind === 'exam' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('Data da prova')}><Input type="date" min={addDaysKey(s.startDate, 1)} value={effective.examDate} onChange={(e) => e.target.value && set('examDate', e.target.value)} /></Field>
              {(exams.data ?? []).length > 0 && (
                <Field label={t('Ou escolha uma prova cadastrada')}>
                  <select className="h-10 w-full rounded-xl border border-ink-600 bg-ink-900 px-3 text-sm" value={s.examId ?? ''} onChange={(e) => { const ex = exams.data!.find((x) => x.id === e.target.value); setS((x) => ({ ...x, examId: ex?.id ?? null, examDate: ex?.date ?? x.examDate })); }}>
                    <option value="">—</option>
                    {exams.data!.filter((e) => e.date > s.startDate).map((e) => <option key={e.id} value={e.id}>{e.name} ({fmtDate(e.date)})</option>)}
                  </select>
                </Field>
              )}
            </div>
          )}
          <Field group label={t('Quanto tempo você pode estudar por dia?')}>
            <div className="flex flex-wrap items-center gap-2">
              {[15, 30, 45, 60, 90, 120, 180].map((m) => <Chip key={m} active={s.minutesPerDay === m} onClick={() => set('minutesPerDay', m)}>{fmtMin(m)}</Chip>)}
              <Input type="number" aria-label={t('Minutos por dia')} className="w-24!" min={5} max={720} value={s.minutesPerDay} onChange={(e) => set('minutesPerDay', clampInt(e.target.value, 5, 720))} />
              <span className="text-sm text-ink-400">{t('min')}</span>
            </div>
          </Field>
          <Field group label={t('Em quais dias da semana?')}>
            <div className="flex flex-wrap items-center gap-1.5">
              {WEEKDAYS.map((d, i) => (
                <button key={d} type="button" onClick={() => set('weekdays', s.weekdays.includes(i) ? s.weekdays.filter((x) => x !== i) : [...s.weekdays, i].sort())} className={cx('h-9 w-12 rounded-lg border text-xs font-semibold', s.weekdays.includes(i) ? 'border-brand-400 bg-brand-500/15 text-brand-300' : 'border-ink-600 text-ink-400')}>{t(d)}</button>
              ))}
              <button type="button" className="ml-2 text-xs font-semibold text-ink-400 hover:text-ink-100" onClick={() => set('weekdays', [1, 2, 3, 4, 5])}>{t('Só dias úteis')}</button>
              <button type="button" className="ml-2 text-xs font-semibold text-ink-400 hover:text-ink-100" onClick={() => set('weekdays', [0, 1, 2, 3, 4, 5, 6])}>{t('Todos')}</button>
            </div>
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field group label={t('Sessões')}>
              <div className="flex gap-2">
                {([['short', t('Curtas (~25 min)')], ['long', t('Longas (~50 min)')]] as [SessionStyle, string][]).map(([k, l]) => <Chip key={k} active={s.sessionStyle === k} onClick={() => set('sessionStyle', k)}>{l}</Chip>)}
              </div>
            </Field>
            <Field label={t('Seu conhecimento atual do conteúdo')}>
              <select className="h-10 w-full rounded-xl border border-ink-600 bg-ink-900 px-3 text-sm" value={s.currentLevel} onChange={(e) => set('currentLevel', e.target.value as CurrentLevel)}>
                <option value="none">{t('Nunca estudei')}</option>
                <option value="basic">{t('Conheço o básico')}</option>
                <option value="intermediate">{t('Já estudei, preciso reforçar')}</option>
                <option value="advanced">{t('Domino bem, quero revisar')}</option>
              </select>
            </Field>
          </div>
          <Field group label={t('Nível de domínio que você quer alcançar')}>
            <div className="grid gap-2 sm:grid-cols-3">
              {([['familiar', t('Conhecer o conteúdo'), t('reconhecer e entender')], ['proficient', t('Resolver exercícios'), t('típicos de prova')], ['mastery', t('Dominar'), t('resolver problemas novos')]] as [MasteryTarget, string, string][]).map(([k, l, d]) => (
                <Chip key={k} active={s.target === k} onClick={() => set('target', k)}><span className="block">{l}</span><span className="block text-[11px] font-normal opacity-70">{d}</span></Chip>
              ))}
            </div>
          </Field>
        </Card>
      </div>

      <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <PreviewCard plan={preview.data} loading={preview.isFetching && !preview.data} totalDays={totalDays} perDay={s.minutesPerDay} onSuggestion={(sug) => {
          if (sug.minutesPerDay) set('minutesPerDay', sug.minutesPerDay);
          if (sug.endDate) { setGoalKind('deadline'); set('endDate', sug.endDate); }
          if (sug.target) set('target', sug.target);
          if (sug.kind === 'more_weekdays') set('weekdays', [0, 1, 2, 3, 4, 5, 6]);
        }} />
        <div className="flex gap-2">
          {onCancel && <Button variant="ghost" onClick={onCancel}>{t('Cancelar')}</Button>}
          <Button size="lg" className="flex-1" loading={save.isPending} disabled={!preview.data || preview.data.studyDays === 0} onClick={() => save.mutate()}>
            {preview.data && !preview.data.feasible ? t('Salvar plano possível') : t('Salvar plano')}
          </Button>
        </div>
        <p className="text-xs text-ink-400"><Info className="mr-1 inline size-3.5" />{t('As previsões são estimativas, não garantia de aprendizado. Você pode mudar prazo e disponibilidade quando quiser.')}</p>
      </div>
    </div>
  );
}

function PreviewCard({ plan, loading, totalDays, perDay, onSuggestion }: { plan?: StudyPlan; loading: boolean; totalDays: number; perDay: number; onSuggestion: (s: StudyPlan['suggestions'][number]) => void }) {
  if (loading || !plan) return <Card><Spinner label={t('Calculando…')} /></Card>;
  const ok = plan.feasible;
  return (
    <Card className={cx(ok ? 'border-brand-500/30' : 'border-danger-500/40')}>
      <div className={cx('mb-3 flex items-center gap-2 font-semibold', ok ? 'text-brand-300' : 'text-danger-400')}>
        {ok ? <CheckCircle2 className="size-5" /> : <AlertTriangle className="size-5" />}
        {ok ? t('Plano viável') : t('Meta original inviável')}
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <Metric label={t('Tempo necessário')} value={fmtMin(plan.requiredMinutes)} />
        <Metric label={t('Tempo disponível')} value={fmtMin(plan.capacityMinutes)} />
        <Metric label={t('Dias de estudo')} value={t('{atual} de {total}', { atual: plan.studyDays, total: Math.max(0, totalDays) })} />
        <Metric label={t('Por dia')} value={fmtMin(perDay)} />
        {plan.learningEndsOn && <Metric label={t('Conteúdo novo até')} value={fmtDate(plan.learningEndsOn)} />}
        {plan.readyBy && <Metric label={t('Pronto em (estimativa)')} value={fmtDate(plan.readyBy)} />}
      </dl>
      <Progress value={plan.load} className="mt-4" color={plan.load > 0.92 ? 'danger' : 'brand'} />
      <div className="mt-1 text-[11px] text-ink-400">{t('{pct}% do tempo disponível ocupado', { pct: Math.round(plan.load * 100) })}</div>
      {plan.messages.length > 0 && (
        <ul className="mt-4 space-y-2 text-sm">
          {plan.messages.map((m, i) => <li key={i} className={cx('rounded-lg px-3 py-2', m.code === 'infeasible' || m.code === 'no_study_days' ? 'bg-danger-500/10 text-danger-400' : 'bg-ink-800 text-ink-300')}>{coreText(m.message)}</li>)}
        </ul>
      )}
      {plan.suggestions.length > 0 && (
        <div className="mt-4">
          <div className="mb-2 text-sm font-semibold text-ink-200">{t('Para cumprir a meta original')}</div>
          <div className="space-y-1.5">
            {plan.suggestions.map((s, i) => (
              <button key={i} onClick={() => onSuggestion(s)} className="w-full rounded-lg border border-ink-600 px-3 py-2 text-left text-sm hover:border-brand-500 hover:bg-brand-500/5">{coreText(s.message)}</button>
            ))}
          </div>
        </div>
      )}
      {plan.weeks.length > 0 && (
        <div className="mt-4">
          <div className="mb-2 text-sm font-semibold text-ink-200">{t('Metas semanais')}</div>
          <ul className="space-y-1.5 text-sm">
            {plan.weeks.map((w, i) => (
              <li key={w.weekStart} className="flex justify-between gap-2 text-ink-300">
                <span>{t('Semana {n}', { n: i + 1 })}</span>
                <span className="text-right text-xs">{fmtMin(w.plannedMinutes)} · {tn(w.newLessons, '{n} lição', '{n} lições')} · {tn(w.reviews, '{n} revisão', '{n} revisões')}{w.unitsFinished.length ? ' · ' + t('concluir {n} unid.', { n: w.unitsFinished.length }) : ''}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function PlanView({ trackId, onEdit }: { trackId: string; onEdit: () => void }) {
  const { repo, study } = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const view = useTrackView(trackId);
  const data = useQuery({
    queryKey: ['plan-view', trackId],
    queryFn: async () => {
      const bundle = (await loadPlan(repo, trackId))!;
      const sessions = (await repo.sessionsSince(new Date(Date.now() - 60 * 86_400_000).toISOString())).filter((s) => s.trackId === trackId);
      const byDay = new Map<string, number>();
      for (const s of sessions) byDay.set(localDayKey(new Date(s.startedAt)), (byDay.get(localDayKey(new Date(s.startedAt))) ?? 0) + s.activeMs / 60000);
      const since = bundle.stored.createdAt.slice(0, 10);
      const studied = [...byDay].filter(([d]) => d >= since).reduce((a, [, m]) => a + m, 0);
      const recent = Array.from({ length: 14 }, (_, i) => Math.round(byDay.get(addDaysKey(localDayKey(new Date()), i - 13)) ?? 0));
      return { bundle, studied, recent };
    },
  });
  const replan = useMutation({
    mutationFn: async () => replanFromToday(repo, study, data.data!.bundle),
    onSuccess: () => {
      void qc.invalidateQueries();
      toast(t('Cronograma reorganizado a partir de hoje.'));
    },
  });
  if (!data.data || !view.data) return <Spinner />;
  const { bundle, studied, recent } = data.data;
  const completed = new Set([...view.data.progress.values()].filter((p) => p.status === 'completed').map((p) => p.lessonId));
  const st = planStatus(bundle, completed, recent);
  const lessons = view.data.tree.lessons;
  const doneLessons = lessons.filter((l) => completed.has(l.id)).length;
  const conceptVals = [...view.data.concepts.values()];
  const avgMastery = view.data.tree.concepts.length ? conceptVals.reduce((a, c) => a + c.mastery, 0) / view.data.tree.concepts.length : 0;
  const plannedSoFar = bundle.plan.days.filter((d) => d.date <= st.today).reduce((s, d) => s + d.plannedMinutes, 0);
  const upcoming = bundle.plan.days.filter((d) => d.date >= st.today);
  const past = bundle.plan.days.filter((d) => d.date < st.today && d.items.some((i) => !isItemDone(i, bundle.done, completed)));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{t('Plano de estudos')}</h1>
          <p className="mt-2 max-w-2xl text-[16px] leading-relaxed text-ink-400">{view.data.tree.track.title} · {bundle.settings.goal.label} · {t('{tempo}/dia', { tempo: fmtMin(bundle.settings.minutesPerDay) })}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => replan.mutate()} loading={replan.isPending}><RefreshCw className="size-4" /> {t('Reorganizar a partir de hoje')}</Button>
          <Button variant="secondary" onClick={onEdit}><Settings2 className="size-4" /> {t('Editar metas')}</Button>
        </div>
      </div>

      {st.needsReplan && (
        <Card className="flex items-center gap-3 border-danger-500/40 bg-danger-500/5">
          <AlertTriangle className="size-5 shrink-0 text-danger-400" />
          <div className="flex-1 text-sm text-ink-200">{tn(st.overdue, 'Você tem {n} atividade atrasada.', 'Você tem {n} atividades atrasadas.')} {bundle.plan.feasible ? t('Reorganize o cronograma para redistribuir nos próximos dias.') : t('Reorganize o cronograma para redistribuir nos próximos dias, ou ajuste o prazo ou o tempo por dia.')}</div>
          <Button size="sm" onClick={() => replan.mutate()} loading={replan.isPending}>{t('Reorganizar')}</Button>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <MetricCard label={t('Dias restantes')} value={String(st.daysLeft)} />
        <MetricCard label={t('Planejado por dia')} value={fmtMin(bundle.settings.minutesPerDay)} />
        <MetricCard label={t('Estudado de fato')} value={fmtMin(Math.round(studied))} sub={t('planejado até hoje: {tempo}', { tempo: fmtMin(plannedSoFar) })} />
        <MetricCard label={t('Previsão de conclusão')} value={st.forecast.date ? fmtDate(st.forecast.date) : '—'} sub={st.forecast.basedOn === 'history' ? t('pelo seu ritmo real') : t('pelo ritmo planejado')} />
        <MetricCard label={t('Etapas concluídas')} value={`${doneLessons}/${lessons.length}`} />
        <MetricCard label={t('Lições pendentes')} value={String(lessons.filter((l) => l.kind !== 'boss' && !completed.has(l.id)).length)} />
        <Card className="flex items-center gap-3 p-4">
          <Ring value={lessons.length ? doneLessons / lessons.length : 0} size={48} stroke={5}><span className="text-[10px]">{lessons.length ? Math.round((doneLessons / lessons.length) * 100) : 0}%</span></Ring>
          <div className="text-xs text-ink-400">{t('Progresso geral')}</div>
        </Card>
        <MetricCard label={t('Domínio alcançado')} value={view.data.tree.concepts.length ? t(masteryLabel(avgMastery)) : '—'} sub={view.data.tree.concepts.length ? t('meta: {nivel}', { nivel: targetLabel(bundle.settings.target) }) : t('sem conceitos mapeados')} />
      </div>

      {!bundle.plan.feasible && bundle.plan.messages.length > 0 && (
        <Card className="border-xp-500/30 text-sm text-ink-300">{bundle.plan.messages.map((m, i) => <p key={i}>{coreText(m.message)}</p>)}</Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <SectionTitle>{t('Próximos dias')}</SectionTitle>
          <div className="space-y-3">
            {upcoming.slice(0, 10).map((d) => (
              <Card key={d.date} className={cx('p-4', d.date === st.today && 'border-brand-500/40')}>
                <div className="mb-1 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold"><CalendarDays className="size-4 text-ink-400" />{d.date === st.today ? t('Hoje') : fmtDay(d.date, { weekday: 'long', day: '2-digit', month: 'short' })}</div>
                  <span className="text-xs text-ink-400">{fmtMin(d.plannedMinutes)}{d.sessions.length > 1 ? ' · ' + t('{n} sessões de ~{min} min', { n: d.sessions.length, min: d.sessions[0]! }) : ''}</span>
                </div>
                {d.items.length === 0 ? <p className="text-sm text-ink-500">{t('Dia livre (folga do plano).')}</p> : (
                  <ul className="divide-y divide-ink-700/60">
                    {d.items.map((i) => <PlanItemRow key={i.key} item={i} done={isItemDone(i, bundle.done, completed)} trackId={trackId} planId={bundle.stored.id} />)}
                  </ul>
                )}
              </Card>
            ))}
            {upcoming.length === 0 && <p className="text-sm text-ink-400">{t('O período do plano terminou. Edite as metas para criar um novo cronograma.')}</p>}
          </div>
        </div>
        <div>
          <SectionTitle>{t('Atrasadas')}</SectionTitle>
          {past.length === 0 ? <p className="text-sm text-ink-400">{t('Nenhuma atividade atrasada.')}</p> : (
            <div className="space-y-3">
              {past.map((d) => (
                <Card key={d.date} className="p-4">
                  <div className="mb-1 text-sm font-semibold text-ink-300">{fmtDate(d.date)}</div>
                  <ul className="divide-y divide-ink-700/60">
                    {d.items.filter((i) => !isItemDone(i, bundle.done, completed)).map((i) => <PlanItemRow key={i.key} item={i} done={false} trackId={trackId} planId={bundle.stored.id} />)}
                  </ul>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={cx('rounded-xl border px-3 py-2 text-left text-sm font-semibold transition-colors', active ? 'border-brand-400 bg-brand-500/15 text-brand-300' : 'border-ink-600 text-ink-300 hover:border-ink-500')}>
      {children}
    </button>
  );
}
function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-400">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}
function MetricCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card className="p-4">
      <div className="text-xs text-ink-400">{label}</div>
      <div className="mt-1 text-lg font-bold">{value}</div>
      {sub && <div className="text-[11px] text-ink-400">{sub}</div>}
    </Card>
  );
}
function targetLabel(target: MasteryTarget) {
  return target === 'familiar' ? t('conhecer') : target === 'proficient' ? t('resolver exercícios') : t('dominar');
}
export function fmtDate(d: string) {
  return fmtDay(d, { day: '2-digit', month: '2-digit', year: 'numeric' });
}
function clampInt(v: string, lo: number, hi: number) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo;
}
