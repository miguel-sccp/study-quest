import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ClipboardList, GraduationCap, Lock, Trash2, Users, Wrench } from 'lucide-react';
import { ENEM_AREAS, type EnemArea } from '@sq/core';
import { listClasses } from '../lib/cloud';
import { aiErrorText, useAi } from '../lib/ai';
import { generateEnemQuestions } from '../lib/enem';
import { usePlan } from '../lib/premium';
import { pickRealQuestions, realCount } from '../lib/realExams';
import { blockedToolExams, classExamLimits, setClassExamTime, classExamResults, classOverview, classSubjects, createClassExam, deleteClassExam, myClassExams, newClassExamTitle, setClassExamTools, type ClassExam } from '../lib/teacher';
import { Badge, Button, Card, Field, Input, Progress, SectionTitle, Select, Spinner, Textarea, cx, useToast } from '../ui/kit';
import { ActivitiesSection, ClassSettingsCard, HeatmapSection, LessonsSection, RankingSection, StudentReportModal, StudentsCard, TeacherPlanUpsell, useClassBoard } from './TeacherPlanSections';
import type { EnemQuestion } from '@sq/core';
import { fmtDate, fmtNum, t, tn } from '../lib/i18n';

const fmtShort = (iso: string) => fmtDate(iso, { day: 'numeric', month: 'short' });
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Painel do professor: só o dono da turma abre. */
export function TeacherPanel() {
  const { id = '' } = useParams();
  const plan = usePlan();
  const classes = useQuery({ queryKey: ['cloud', 'classes'], queryFn: listClasses });
  const c = classes.data?.find((x) => x.id === id && x.mine);
  const overview = useQuery({ queryKey: ['cloud', 'teacher', id, 'overview'], enabled: !!c, queryFn: () => classOverview(id) });
  const subjects = useQuery({ queryKey: ['cloud', 'teacher', id, 'subjects'], enabled: !!c, queryFn: () => classSubjects(id) });
  const board = useClassBoard(id);
  const [reportFor, setReportFor] = useState<string | null>(null);

  if (classes.isLoading) return <div className="p-8"><Spinner /></div>;
  if (!c) return <div className="mx-auto max-w-3xl px-4 py-8 text-sm text-ink-300">{t('Essa turma não é sua.')} <Link to="/turmas" className="text-brand-400 underline">{t('Voltar para Turmas')}</Link></div>;

  const members = overview.data ?? [];
  const studied = members.filter((m) => m.weekXp > 0).length;

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-6 sm:px-8 sm:py-8">
      <header>
        <Link to="/turmas" className="mb-3 inline-flex items-center gap-1 text-[14px] text-brand-400 hover:underline"><ArrowLeft className="size-4" /> {t('Turmas')}</Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{c.name}</h1>
          <Badge tone="brand">{t('Código {codigo}', { codigo: c.code ?? '' })}</Badge>
          {plan === 'professor' && <Badge tone="xp"><GraduationCap className="mr-1 inline size-3.5" />{t('Plano Professor')}</Badge>}
        </div>
        <p className="text-sm text-ink-400">
          {plan === 'professor'
            ? t('Seus alunos usam a IA do Study Quest com o limite do Premium, de graça.')
            : t('Painel do professor. Com o plano Professor, seus alunos usam a IA do Study Quest com o limite do Premium, de graça.')}
        </p>
      </header>

      <section>
        <SectionTitle>{t('Quem estudou nesta semana')}</SectionTitle>
        <Card className="space-y-3">
          {overview.isLoading ? <Spinner /> : members.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-ink-400"><Users className="size-4" /> {t('Nenhum aluno ainda. Passe o código {codigo} para a turma.', { codigo: c.code ?? '' })}</p>
          ) : (
            <>
              <p className="text-sm text-ink-300"><b className="text-ink-100">{t('{a} de {b}', { a: studied, b: members.length })}</b> {t('alunos estudaram desde segunda.')}</p>
              <ul className="divide-y divide-ink-700 overflow-hidden rounded-lg border border-ink-700 bg-folha">
                {members.map((m) => (
                  <li key={m.userId} className="flex items-center gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{m.name || (m.username ? `@${m.username}` : t('Aluno'))}</div>
                      <div className="text-xs text-ink-400">{t('Semana passada: {xp} XP', { xp: fmtNum(m.lastWeekXp) })}</div>
                    </div>
                    {m.weekXp > 0 ? <span className="font-semibold tabular-nums">{t('{xp} XP', { xp: fmtNum(m.weekXp) })}</span> : <Badge tone="danger">{t('ainda não estudou')}</Badge>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </section>

      <section>
        <SectionTitle>{t('Matérias em que a turma mais erra (este mês)')}</SectionTitle>
        <Card className="space-y-3">
          {subjects.isLoading ? <Spinner /> : !subjects.data?.length ? (
            <p className="text-sm text-ink-400">{t('Ainda não há respostas dos alunos neste mês. Os números aparecem quando eles estudam com o app aberto e com internet.')}</p>
          ) : (
            <ul className="space-y-3">
              {subjects.data.map((s, i) => (
                <li key={s.subject}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className={cx('font-medium', i === 0 && 'text-danger-400')}>{s.subject}</span>
                    <span className="text-ink-400">{t('{erros} erros em {respostas} respostas · {pct} de erro', { erros: s.wrong, respostas: s.answered, pct: pct(s.wrongPct) })} · {tn(s.students, '{n} aluno', '{n} alunos')}</span>
                  </div>
                  <Progress value={s.wrongPct} color="danger" className="mt-1.5" />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      {board.data?.teacherPlan ? (
        <>
          <ClassSettingsCard classId={c.id} board={board.data} />
          <StudentsCard classId={c.id} members={members} onOpen={setReportFor} />
          <ActivitiesSection classId={c.id} board={board.data} />
          <HeatmapSection classId={c.id} />
          <RankingSection board={board.data} />
          <LessonsSection classId={c.id} board={board.data} />
          <StudentReportModal classId={c.id} userId={reportFor} onClose={() => setReportFor(null)} />
        </>
      ) : board.data && <TeacherPlanUpsell />}

      <ClassExams classId={c.id} members={members.length} ownQuestions={!!board.data?.teacherPlan} />
    </div>
  );
}

function ClassExams({ classId, members, ownQuestions }: { classId: string; members: number; ownQuestions: boolean }) {
  const router = useAi();
  const qc = useQueryClient();
  const toast = useToast();
  const exams = useQuery({ queryKey: ['cloud', 'class-exams'], queryFn: myClassExams });
  const mine = (exams.data ?? []).filter((e) => e.classId === classId && e.isOwner);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<'real' | 'ia' | 'proprio'>('real');
  const [own, setOwn] = useState<EnemQuestion[]>([]);
  const [areas, setAreas] = useState<EnemArea[]>(ENEM_AREAS.map((a) => a.id));
  const [perArea, setPerArea] = useState(5);
  const [due, setDue] = useState('');
  const [limit, setLimit] = useState(0);
  const [toolsAllowed, setToolsAllowed] = useState(true);
  const [step, setStep] = useState(0);
  const available = realCount(areas);
  const toggle = (a: EnemArea) => setAreas((xs) => (xs.includes(a) ? xs.filter((x) => x !== a) : [...xs, a]));
  const create = useMutation({
    mutationFn: async () => {
      const questions = kind === 'proprio' ? own : kind === 'real' ? pickRealQuestions(areas, perArea) : await generateEnemQuestions(router, areas, perArea, setStep);
      if (!questions.length) throw new Error(t('Nenhuma questão para essas áreas.'));
      const id = await createClassExam({ classId, title: title.trim() || newClassExamTitle(mine.length + 1), kind, areas: kind === 'proprio' ? [...new Set(own.map((x) => x.area))] : areas, questions, due: due || null });
      if (!toolsAllowed) await setClassExamTools(id, false).catch(() => toast(t('O simulado foi criado, mas não deu para bloquear as ferramentas agora. Tente de novo na lista abaixo.'), 'danger'));
      if (limit) await setClassExamTime(id, limit).catch(() => toast(t('O simulado foi criado, mas sem o tempo limite. Tente de novo na lista abaixo.'), 'danger'));
      return questions.length;
    },
    onSuccess: async (n) => {
      setTitle('');
      setLimit(0);
      setDue('');
      setOwn([]);
      setToolsAllowed(true);
      await qc.invalidateQueries({ queryKey: ['cloud', 'class-exams'] });
      await qc.invalidateQueries({ queryKey: ['cloud', 'exam-tools'] });
      await qc.invalidateQueries({ queryKey: ['cloud', 'exam-limits'] });
      toast(t('Simulado criado com {n} questões. Ele já aparece para os alunos em Turmas.', { n }));
    },
    onError: (e) => toast(aiErrorText(e), 'danger'),
  });

  return (
    <section>
      <SectionTitle>{t('Simulados da turma')}</SectionTitle>
      <Card className="space-y-4">
        <p className="text-sm text-ink-300">{t('Monte um simulado uma vez, e todos os alunos fazem as mesmas questões. A nota de cada um aparece aqui.')}</p>
        <Field label={t('Nome do simulado')}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={newClassExamTitle(mine.length + 1)} maxLength={120} />
        </Field>
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={t('Tipo de questão')}>
          {([['real', t('Provas reais'), t('Questões oficiais do Enem, com gabarito oficial.')], ['ia', t('Criadas pela IA'), t('Questões inéditas no estilo do ENEM.')], ...(ownQuestions ? [['proprio', t('Minhas questões'), t('Você escreve as questões e marca a certa.')]] as const : [])] as const).map(([k, lbl, d]) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
              className={cx('rounded-xl border px-4 py-3 text-left', kind === k ? 'border-brand-500 bg-brand-500/8' : 'border-ink-700 hover:border-ink-600')}>
              <span className="block font-medium">{lbl}</span><span className="block text-xs text-ink-400">{d}</span>
            </button>
          ))}
        </div>
        {kind === 'proprio' && <OwnQuestions list={own} onChange={setOwn} />}
        <div className={cx('grid gap-2 sm:grid-cols-2', kind === 'proprio' && 'hidden')}>
          {ENEM_AREAS.map((a) => (
            <label key={a.id} className={cx('flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-2.5', areas.includes(a.id) ? 'border-brand-500 bg-brand-500/8' : 'border-ink-700')}>
              <input type="checkbox" className="mt-1" checked={areas.includes(a.id)} onChange={() => toggle(a.id)} />
              <span className="text-sm font-medium">{t(a.label)}</span>
            </label>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('Questões por área')} className={kind === 'proprio' ? 'hidden' : undefined}>
            <Select value={String(perArea)} onChange={(e) => setPerArea(Number(e.target.value))}>
              {[2, 3, 5, 8, 10].map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </Field>
          <Field label={t('Prazo (opcional)')}>
            <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </Field>
          <Field label={t('Tempo limite')} hint={limit ? t('O relógio começa quando o aluno começa, e a prova é entregue sozinha no fim.') : undefined}>
            <LimitSelect value={limit} onChange={setLimit} />
          </Field>
        </div>
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1" checked={toolsAllowed} onChange={(e) => setToolsAllowed(e.target.checked)} />
          <span>
            <span className="block font-medium">{t('Liberar as ferramentas durante o simulado')}</span>
            <span className="block text-xs text-ink-400">{t('Calculadora, terminal, tradutor e tabuleiro. Desmarque para uma prova sem consulta.')}</span>
          </span>
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button loading={create.isPending} disabled={kind === 'proprio' ? own.length === 0 : !areas.length || (kind === 'real' && available === 0)} onClick={() => create.mutate()}>
            <ClipboardList className="size-4" /> {t('Criar simulado')}
          </Button>
          {kind === 'real' && <span className="text-sm text-ink-400">{t('{n} questões reais disponíveis nessas áreas.', { n: available })}</span>}
          {create.isPending && kind === 'ia' && <span className="text-sm text-ink-400">{t('Criando as questões ({a} de {b} áreas)…', { a: Math.min(step + 1, areas.length), b: areas.length })}</span>}
        </div>
      </Card>

      {exams.isLoading ? <div className="mt-4"><Spinner /></div> : mine.length > 0 && (
        <div className="mt-4 space-y-2">
          {mine.map((e) => <ExamRow key={e.id} e={e} members={members} />)}
        </div>
      )}
    </section>
  );
}

const LIMITS = [15, 30, 45, 60, 90, 120, 180, 300];
function LimitSelect({ value, onChange, className }: { value: number; onChange: (n: number) => void; className?: string }) {
  return (
    <Select aria-label={t('Tempo limite')} className={className} value={String(value)} onChange={(e) => onChange(Number(e.target.value))}>
      <option value="0">{t('Sem limite')}</option>
      {[...new Set([...LIMITS, ...(value ? [value] : [])])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{t('{n} min', { n })}</option>)}
    </Select>
  );
}

function ExamRow({ e, members }: { e: ClassExam; members: number }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const results = useQuery({ queryKey: ['cloud', 'class-exam', e.id], enabled: open, queryFn: () => classExamResults(e.id) });
  const del = useMutation({ mutationFn: () => deleteClassExam(e.id), onSuccess: () => qc.invalidateQueries({ queryKey: ['cloud', 'class-exams'] }) });
  const toast = useToast();
  const blocked = useQuery({ queryKey: ['cloud', 'exam-tools'], queryFn: blockedToolExams });
  const limits = useQuery({ queryKey: ['cloud', 'exam-limits'], queryFn: classExamLimits });
  const time = useMutation({
    mutationFn: (n: number) => setClassExamTime(e.id, n || null),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cloud', 'exam-limits'] }),
    onError: () => toast(t('Não deu para mudar o tempo agora. Tente de novo.'), 'danger'),
  });
  const toolsOff = !!blocked.data?.has(e.id);
  const tools = useMutation({
    mutationFn: () => setClassExamTools(e.id, toolsOff),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cloud', 'exam-tools'] }),
    onError: () => toast(t('Não deu para mudar as ferramentas agora. Tente de novo.'), 'danger'),
  });
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-[1_1_12rem]">
          <div className="font-medium">{e.title}</div>
          <div className="text-xs text-ink-400">
            {e.kind === 'real' ? t('Provas reais') : e.kind === 'proprio' ? t('Questões do professor') : t('Criadas pela IA')} · {t('criado em {data}', { data: fmtShort(e.createdAt) })}{e.due && <> · {t('prazo {data}', { data: fmtShort(`${e.due}T12:00:00`) })}</>}
          </div>
        </div>
        <Badge>{t('{a} de {b} fizeram', { a: e.doneCount ?? 0, b: members })}{e.avgPct != null && <> · {t('média {pct}%', { pct: e.avgPct })}</>}</Badge>
        <Button size="sm" variant="ghost" loading={tools.isPending} onClick={() => tools.mutate()} title={toolsOff ? t('Liberar as ferramentas neste simulado') : t('Bloquear as ferramentas neste simulado')}>
          {toolsOff ? <><Lock className="size-4" /> {t('Ferramentas bloqueadas')}</> : <><Wrench className="size-4" /> {t('Ferramentas liberadas')}</>}
        </Button>
        <LimitSelect className="w-auto" value={limits.data?.get(e.id) ?? 0} onChange={(n) => time.mutate(n)} />
        <Button size="sm" variant="secondary" onClick={() => setOpen((o) => !o)}>{open ? t('Esconder notas') : t('Ver notas')}</Button>
        {confirm ? (
          <>
            <Button size="sm" variant="danger" loading={del.isPending} onClick={() => del.mutate()}>{t('Apagar simulado e notas')}</Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>{t('Voltar')}</Button>
          </>
        ) : (
          <Button size="sm" variant="ghost" aria-label={t('Apagar simulado')} onClick={() => setConfirm(true)}><Trash2 className="size-4" /></Button>
        )}
      </div>
      {open && (results.isLoading ? <Spinner /> : !results.data?.length ? (
        <p className="text-sm text-ink-400">{t('Ninguém terminou ainda.')}</p>
      ) : (
        <ul className="divide-y divide-ink-700 overflow-hidden rounded-xl bg-ink-850 text-sm">
          {results.data.map((r) => (
            <li key={r.userId} className="flex items-center gap-3 px-4 py-2">
              <span className="min-w-0 flex-1 truncate">{r.name || (r.username ? `@${r.username}` : t('Aluno'))}</span>
              <span className="font-semibold tabular-nums">{r.correct}/{r.total}</span>
              <span className="w-12 text-right text-ink-400">{pct(r.correct / r.total)}</span>
            </li>
          ))}
        </ul>
      ))}
    </Card>
  );
}

const LETTERS = ['A', 'B', 'C', 'D', 'E'];
/** Editor das questões do próprio professor (5 alternativas, uma certa). */
function OwnQuestions({ list, onChange }: { list: EnemQuestion[]; onChange: (l: EnemQuestion[]) => void }) {
  const [q, setQ] = useState<EnemQuestion>({ area: 'linguagens', topic: '', text: '', options: ['', '', '', '', ''], correct: 0, explanation: '' });
  const ok = q.text.trim().length > 3 && q.options.filter((o) => o.trim()).length >= 2 && !!q.options[q.correct]?.trim();
  const add = () => {
    const options = q.options.map((o) => o.trim()).filter(Boolean);
    const correct = options.indexOf(q.options[q.correct]!.trim());
    onChange([...list, { ...q, text: q.text.trim(), topic: q.topic.trim() || 'Questão do professor', options, correct, explanation: q.explanation.trim() }]);
    setQ({ ...q, text: '', options: ['', '', '', '', ''], correct: 0, explanation: '' });
  };
  return (
    <div className="space-y-3 rounded-xl bg-ink-850 p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('Área')}>
          <Select value={q.area} onChange={(e) => setQ({ ...q, area: e.target.value as EnemArea })}>{ENEM_AREAS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</Select>
        </Field>
        <Field label={t('Assunto (opcional)')}><Input value={q.topic} maxLength={80} onChange={(e) => setQ({ ...q, topic: e.target.value })} /></Field>
      </div>
      <Field label={t('Enunciado')}><Textarea rows={3} maxLength={3000} value={q.text} onChange={(e) => setQ({ ...q, text: e.target.value })} /></Field>
      {q.options.map((o, i) => (
        <label key={i} className="flex items-center gap-2 text-sm">
          <input type="radio" name="certa" checked={q.correct === i} onChange={() => setQ({ ...q, correct: i })} aria-label={t('Alternativa {letra} é a certa', { letra: LETTERS[i]! })} />
          <span className="w-4 font-semibold">{LETTERS[i]}</span>
          <Input value={o} maxLength={600} onChange={(e) => setQ({ ...q, options: q.options.map((x, j) => (j === i ? e.target.value : x)) })} />
        </label>
      ))}
      <Field label={t('Explicação da resposta (opcional)')}><Input value={q.explanation} maxLength={1500} onChange={(e) => setQ({ ...q, explanation: e.target.value })} /></Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" variant="secondary" disabled={!ok} onClick={add}>{t('Adicionar questão')}</Button>
        <span className="text-sm text-ink-400">{tn(list.length, '{n} questão no simulado.', '{n} questões no simulado.')} {t('Marque a bolinha da alternativa certa.')}</span>
      </div>
      {list.length > 0 && (
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          {list.map((x, i) => <li key={i}><span className="line-clamp-1">{x.text}</span> <button type="button" className="text-xs text-ink-400 hover:text-danger-400" onClick={() => onChange(list.filter((_, j) => j !== i))}>{t('tirar')}</button></li>)}
        </ol>
      )}
    </div>
  );
}
