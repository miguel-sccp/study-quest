import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ClipboardList, GraduationCap, Trash2, Users } from 'lucide-react';
import { ENEM_AREAS, type EnemArea } from '@sq/core';
import { listClasses } from '../lib/cloud';
import { aiErrorText, useAi } from '../lib/ai';
import { generateEnemQuestions } from '../lib/enem';
import { usePlan } from '../lib/premium';
import { pickRealQuestions, realCount } from '../lib/realExams';
import { classExamResults, classOverview, classSubjects, createClassExam, deleteClassExam, myClassExams, newClassExamTitle, type ClassExam } from '../lib/teacher';
import { Badge, Button, Card, Field, Input, Progress, SectionTitle, Select, Spinner, Textarea, cx, useToast } from '../ui/kit';
import { ActivitiesSection, ClassSettingsCard, HeatmapSection, LessonsSection, RankingSection, StudentReportModal, StudentsCard, TeacherPlanUpsell, useClassBoard } from './TeacherPlanSections';
import type { EnemQuestion } from '@sq/core';

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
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
  if (!c) return <div className="mx-auto max-w-3xl px-4 py-8 text-sm text-ink-300">Essa turma não é sua. <Link to="/turmas" className="text-brand-400 underline">Voltar para Turmas</Link></div>;

  const members = overview.data ?? [];
  const studied = members.filter((m) => m.weekXp > 0).length;

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-6 sm:px-8 sm:py-8">
      <header>
        <Link to="/turmas" className="mb-3 inline-flex items-center gap-1 text-[14px] text-brand-400 hover:underline"><ArrowLeft className="size-4" /> Turmas</Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight">{c.name}</h1>
          <Badge tone="brand">Código {c.code}</Badge>
          {plan === 'professor' && <Badge tone="xp"><GraduationCap className="mr-1 inline size-3.5" />Plano Professor</Badge>}
        </div>
        <p className="text-sm text-ink-400">
          {plan === 'professor'
            ? 'Seus alunos usam a IA do Study Quest com o limite do Premium, de graça.'
            : 'Painel do professor. Com o plano Professor, seus alunos usam a IA do Study Quest com o limite do Premium, de graça.'}
        </p>
      </header>

      <section>
        <SectionTitle>Quem estudou nesta semana</SectionTitle>
        <Card className="space-y-3">
          {overview.isLoading ? <Spinner /> : members.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-ink-400"><Users className="size-4" /> Nenhum aluno ainda. Passe o código {c.code} para a turma.</p>
          ) : (
            <>
              <p className="text-sm text-ink-300"><b className="text-ink-100">{studied} de {members.length}</b> alunos estudaram desde segunda.</p>
              <ul className="divide-y divide-ink-700 overflow-hidden rounded-2xl bg-ink-850">
                {members.map((m) => (
                  <li key={m.userId} className="flex items-center gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{m.name || (m.username ? `@${m.username}` : 'Aluno')}</div>
                      <div className="text-xs text-ink-400">Semana passada: {m.lastWeekXp.toLocaleString('pt-BR')} XP</div>
                    </div>
                    {m.weekXp > 0 ? <span className="font-semibold tabular-nums">{m.weekXp.toLocaleString('pt-BR')} XP</span> : <Badge tone="danger">ainda não estudou</Badge>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </section>

      <section>
        <SectionTitle>Matérias em que a turma mais erra (este mês)</SectionTitle>
        <Card className="space-y-3">
          {subjects.isLoading ? <Spinner /> : !subjects.data?.length ? (
            <p className="text-sm text-ink-400">Ainda não há respostas dos alunos neste mês. Os números aparecem quando eles estudam com o app aberto e com internet.</p>
          ) : (
            <ul className="space-y-3">
              {subjects.data.map((s, i) => (
                <li key={s.subject}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className={cx('font-medium', i === 0 && 'text-danger-400')}>{s.subject}</span>
                    <span className="text-ink-400">{s.wrong} erros em {s.answered} respostas · {pct(s.wrongPct)} de erro · {s.students} {s.students === 1 ? 'aluno' : 'alunos'}</span>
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
  const [step, setStep] = useState(0);
  const available = realCount(areas);
  const toggle = (a: EnemArea) => setAreas((xs) => (xs.includes(a) ? xs.filter((x) => x !== a) : [...xs, a]));
  const create = useMutation({
    mutationFn: async () => {
      const questions = kind === 'proprio' ? own : kind === 'real' ? pickRealQuestions(areas, perArea) : await generateEnemQuestions(router, areas, perArea, setStep);
      if (!questions.length) throw new Error('Nenhuma questão para essas áreas.');
      await createClassExam({ classId, title: title.trim() || newClassExamTitle(mine.length + 1), kind, areas: kind === 'proprio' ? [...new Set(own.map((x) => x.area))] : areas, questions, due: due || null });
      return questions.length;
    },
    onSuccess: async (n) => {
      setTitle('');
      setDue('');
      setOwn([]);
      await qc.invalidateQueries({ queryKey: ['cloud', 'class-exams'] });
      toast(`Simulado criado com ${n} questões. Ele já aparece para os alunos em Turmas.`);
    },
    onError: (e) => toast(aiErrorText(e), 'danger'),
  });

  return (
    <section>
      <SectionTitle>Simulados da turma</SectionTitle>
      <Card className="space-y-4">
        <p className="text-sm text-ink-300">Monte um simulado uma vez, e todos os alunos fazem as mesmas questões. A nota de cada um aparece aqui.</p>
        <Field label="Nome do simulado">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={newClassExamTitle(mine.length + 1)} maxLength={120} />
        </Field>
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Tipo de questão">
          {([['real', 'Provas reais', 'Questões oficiais do Enem, com gabarito oficial.'], ['ia', 'Criadas pela IA', 'Questões inéditas no estilo do ENEM.'], ...(ownQuestions ? [['proprio', 'Minhas questões', 'Você escreve as questões e marca a certa.']] as const : [])] as const).map(([k, t, d]) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
              className={cx('rounded-xl border px-4 py-3 text-left', kind === k ? 'border-brand-500 bg-brand-500/8' : 'border-ink-700 hover:border-ink-600')}>
              <span className="block font-medium">{t}</span><span className="block text-xs text-ink-400">{d}</span>
            </button>
          ))}
        </div>
        {kind === 'proprio' && <OwnQuestions list={own} onChange={setOwn} />}
        <div className={cx('grid gap-2 sm:grid-cols-2', kind === 'proprio' && 'hidden')}>
          {ENEM_AREAS.map((a) => (
            <label key={a.id} className={cx('flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-2.5', areas.includes(a.id) ? 'border-brand-500 bg-brand-500/8' : 'border-ink-700')}>
              <input type="checkbox" className="mt-1" checked={areas.includes(a.id)} onChange={() => toggle(a.id)} />
              <span className="text-sm font-medium">{a.label}</span>
            </label>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Questões por área" className={kind === 'proprio' ? 'hidden' : undefined}>
            <Select value={String(perArea)} onChange={(e) => setPerArea(Number(e.target.value))}>
              {[2, 3, 5, 8, 10].map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </Field>
          <Field label="Prazo (opcional)">
            <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button loading={create.isPending} disabled={kind === 'proprio' ? own.length === 0 : !areas.length || (kind === 'real' && available === 0)} onClick={() => create.mutate()}>
            <ClipboardList className="size-4" /> Criar simulado
          </Button>
          {kind === 'real' && <span className="text-sm text-ink-400">{available} questões reais disponíveis nessas áreas.</span>}
          {create.isPending && kind === 'ia' && <span className="text-sm text-ink-400">Criando as questões ({Math.min(step + 1, areas.length)} de {areas.length} áreas)…</span>}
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

function ExamRow({ e, members }: { e: ClassExam; members: number }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const results = useQuery({ queryKey: ['cloud', 'class-exam', e.id], enabled: open, queryFn: () => classExamResults(e.id) });
  const del = useMutation({ mutationFn: () => deleteClassExam(e.id), onSuccess: () => qc.invalidateQueries({ queryKey: ['cloud', 'class-exams'] }) });
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="font-medium">{e.title}</div>
          <div className="text-xs text-ink-400">
            {e.kind === 'real' ? 'Provas reais' : e.kind === 'proprio' ? 'Questões do professor' : 'Criadas pela IA'} · criado em {fmtDate(e.createdAt)}{e.due ? ` · prazo ${fmtDate(`${e.due}T12:00:00`)}` : ''}
          </div>
        </div>
        <Badge>{e.doneCount ?? 0} de {members} fizeram{e.avgPct != null ? ` · média ${e.avgPct}%` : ''}</Badge>
        <Button size="sm" variant="secondary" onClick={() => setOpen((o) => !o)}>{open ? 'Esconder notas' : 'Ver notas'}</Button>
        {confirm ? (
          <>
            <Button size="sm" variant="danger" loading={del.isPending} onClick={() => del.mutate()}>Apagar simulado e notas</Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>Voltar</Button>
          </>
        ) : (
          <Button size="sm" variant="ghost" aria-label="Apagar simulado" onClick={() => setConfirm(true)}><Trash2 className="size-4" /></Button>
        )}
      </div>
      {open && (results.isLoading ? <Spinner /> : !results.data?.length ? (
        <p className="text-sm text-ink-400">Ninguém terminou ainda.</p>
      ) : (
        <ul className="divide-y divide-ink-700 overflow-hidden rounded-xl bg-ink-850 text-sm">
          {results.data.map((r) => (
            <li key={r.userId} className="flex items-center gap-3 px-4 py-2">
              <span className="min-w-0 flex-1 truncate">{r.name || (r.username ? `@${r.username}` : 'Aluno')}</span>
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
        <Field label="Área">
          <Select value={q.area} onChange={(e) => setQ({ ...q, area: e.target.value as EnemArea })}>{ENEM_AREAS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</Select>
        </Field>
        <Field label="Assunto (opcional)"><Input value={q.topic} maxLength={80} onChange={(e) => setQ({ ...q, topic: e.target.value })} /></Field>
      </div>
      <Field label="Enunciado"><Textarea rows={3} maxLength={3000} value={q.text} onChange={(e) => setQ({ ...q, text: e.target.value })} /></Field>
      {q.options.map((o, i) => (
        <label key={i} className="flex items-center gap-2 text-sm">
          <input type="radio" name="certa" checked={q.correct === i} onChange={() => setQ({ ...q, correct: i })} aria-label={`Alternativa ${LETTERS[i]} é a certa`} />
          <span className="w-4 font-semibold">{LETTERS[i]}</span>
          <Input value={o} maxLength={600} onChange={(e) => setQ({ ...q, options: q.options.map((x, j) => (j === i ? e.target.value : x)) })} />
        </label>
      ))}
      <Field label="Explicação da resposta (opcional)"><Input value={q.explanation} maxLength={1500} onChange={(e) => setQ({ ...q, explanation: e.target.value })} /></Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" variant="secondary" disabled={!ok} onClick={add}>Adicionar questão</Button>
        <span className="text-sm text-ink-400">{list.length} {list.length === 1 ? 'questão' : 'questões'} no simulado. Marque a bolinha da alternativa certa.</span>
      </div>
      {list.length > 0 && (
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          {list.map((x, i) => <li key={i}><span className="line-clamp-1">{x.text}</span> <button type="button" className="text-xs text-ink-400 hover:text-danger-400" onClick={() => onChange(list.filter((_, j) => j !== i))}>tirar</button></li>)}
        </ol>
      )}
    </div>
  );
}
