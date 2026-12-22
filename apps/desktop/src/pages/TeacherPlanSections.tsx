import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, BookOpen, Crown, Download, FileSpreadsheet, Flame, GraduationCap, Link2, Lock, PenLine, Plus, Sparkles, Trash2, Trophy } from 'lucide-react';
import { buildEssayRequest, extractJson, parseEssayGrade, type EssayGrade } from '@sq/core';
import { useAi, aiErrorText } from '../lib/ai';
import { isTauri } from '../platform/env';
import { openTeacherCheckout, PRICES, priceLabel } from '../lib/prices';
import {
  ACTIVITY_KINDS, ENGAGEMENT_LABEL, TERMS, classBoard, classEngagement, deleteActivity, deleteLesson, fmtPts, gradebook, gradebookCsv, heatLevel, heatmap,
  inactiveStudents, kindLabel, lessonTracks, markDone, parseGrade, submitEssay, saveActivity, saveLesson, setClassSettings, setEngagement, setGrade, studentReport, termLabel, termOf,
  totalsByTerm, type Activity, type ActivityKind, type ClassBoard, type Engagement, type GradeCell,
} from '../lib/teacherPlan';
import type { ClassMemberStats } from '../lib/teacher';
import { Badge, Button, Card, Field, Input, Modal, Progress, SectionTitle, Select, Spinner, Textarea, cx, useToast } from '../ui/kit';

const fmtDay = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
const today = () => new Date().toISOString().slice(0, 10);

export const TEACHER_FEATURES = [
  'Turmas sem limite e sem limite de alunos',
  'Atividades com nota (trabalho, prova...) somadas por bimestre',
  'Tarefas com prazo: o app avisa o aluno',
  'Simulado com as suas próprias questões',
  'Redações da turma corrigidas com ajuda da IA',
  'Relatório por aluno e mapa de calor da turma',
  'Ranking só da turma e alerta de quem sumiu',
  'Exportar o boletim em planilha',
  'Banco de aulas: cole links e vira trilha',
  'Alunos usam a IA com o limite do Premium, de graça',
];

/** Para quem ainda não tem o plano Professor: o que vem nele e o botão de assinar (teste grátis enquanto a venda não liga). */
export function TeacherPlanUpsell() {
  return (
    <Card className="space-y-3 border border-xp-500/40">
      <div className="flex items-center gap-2 font-semibold"><GraduationCap className="size-5 text-xp-400" /> Plano Professor</div>
      <p className="text-sm text-ink-300">Com o plano Professor você ganha tudo isto. Os alunos continuam de graça.</p>
      <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
        {TEACHER_FEATURES.map((f) => <li key={f} className="flex gap-2"><Lock className="mt-0.5 size-3.5 shrink-0 text-ink-500" />{f}</li>)}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => openTeacherCheckout()}><Crown className="size-4" /> Assinar Professor · {priceLabel(PRICES.professor.month)} por mês</Button>
      </div>
    </Card>
  );
}

export function useClassBoard(classId: string) {
  return useQuery({ queryKey: ['cloud', 'board', classId], queryFn: () => classBoard(classId) });
}

/** Configurações da turma: notas (opcionais) e ranking da turma. */
export function ClassSettingsCard({ classId, board }: { classId: string; board: ClassBoard }) {
  const qc = useQueryClient();
  const toast = useToast();
  const save = useMutation({
    mutationFn: ({ g, r }: { g: boolean; r: boolean }) => setClassSettings(classId, g, r),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cloud', 'board', classId] }),
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  const row = (label: string, hint: string, on: boolean, flip: () => void) => (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" className="mt-1" checked={on} disabled={save.isPending} onChange={flip} />
      <span><span className="block font-medium">{label}</span><span className="block text-xs text-ink-400">{hint}</span></span>
    </label>
  );
  return (
    <Card className="space-y-3">
      {row('Notas no estilo boletim', 'As atividades com valor somam a nota de cada aluno por bimestre. Cada aluno vê só as dele. Desligado, as notas ficam escondidas dos alunos.', board.gradesEnabled, () => save.mutate({ g: !board.gradesEnabled, r: board.rankingEnabled }))}
      {row('Ranking da turma', 'Os alunos veem o XP da semana dos colegas da turma.', board.rankingEnabled, () => save.mutate({ g: board.gradesEnabled, r: !board.rankingEnabled }))}
    </Card>
  );
}

/** Alerta de quem sumiu (7 dias sem estudar) + empenho (só o professor vê). */
export function StudentsCard({ classId, members, onOpen }: { classId: string; members: ClassMemberStats[]; onOpen: (userId: string) => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const eng = useQuery({ queryKey: ['cloud', 'engagement', classId], queryFn: () => classEngagement(classId) });
  const set = useMutation({
    mutationFn: ({ u, v }: { u: string; v: Engagement }) => setEngagement(classId, u, v),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cloud', 'engagement', classId] }),
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  const gone = inactiveStudents(members);
  return (
    <section>
      <SectionTitle>Alunos</SectionTitle>
      <Card className="space-y-3">
        {gone.length > 0 && (
          <div className="flex gap-2 rounded-xl bg-danger-500/10 px-3 py-2 text-sm text-danger-300">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>{gone.length === 1 ? '1 aluno não estuda' : `${gone.length} alunos não estudam`} há 7 dias ou mais: {gone.map((m) => m.name || 'Aluno').join(', ')}.</span>
          </div>
        )}
        {members.length === 0 ? <p className="text-sm text-ink-400">Nenhum aluno ainda.</p> : (
          <ul className="divide-y divide-ink-700 overflow-hidden rounded-2xl bg-ink-850">
            {members.map((m) => (
              <li key={m.userId} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                <button type="button" className="min-w-0 flex-1 truncate text-left font-medium hover:text-brand-400" onClick={() => onOpen(m.userId)}>{m.name || (m.username ? `@${m.username}` : 'Aluno')}</button>
                <Select aria-label="Empenho (só você vê)" className="!w-auto !py-1 text-sm" value={eng.data?.get(m.userId) ?? 'sem_opiniao'} onChange={(e) => set.mutate({ u: m.userId, v: e.target.value as Engagement })}>
                  {(Object.keys(ENGAGEMENT_LABEL) as Engagement[]).map((k) => <option key={k} value={k}>{ENGAGEMENT_LABEL[k]}</option>)}
                </Select>
                <Button size="sm" variant="ghost" onClick={() => onOpen(m.userId)}>Relatório</Button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-ink-400">O empenho é uma anotação sua: o aluno nunca vê.</p>
      </Card>
    </section>
  );
}

export function StudentReportModal({ classId, userId, onClose }: { classId: string; userId: string | null; onClose: () => void }) {
  const r = useQuery({ queryKey: ['cloud', 'student-report', classId, userId], enabled: !!userId, queryFn: () => studentReport(classId, userId!) });
  const d = r.data;
  const maxXp = Math.max(1, ...(d?.weeks.map((w) => w.xp) ?? [1]));
  return (
    <Modal open={!!userId} onClose={onClose} title={d ? `Relatório de ${d.name}` : 'Relatório'} wide>
      {r.isLoading || !d ? <Spinner /> : (
        <div className="space-y-5 text-sm">
          <p className="text-ink-400">{d.lastSeen ? `Estudou pela última vez em ${fmtDay(d.lastSeen)}.` : 'Ainda não estudou com o app conectado.'}</p>
          <div>
            <div className="mb-2 font-semibold">XP por semana (8 semanas)</div>
            {d.weeks.length === 0 ? <p className="text-ink-400">Sem estudo registrado.</p> : (
              <div className="flex h-24 items-end gap-1.5">
                {d.weeks.map((w) => <div key={w.week} title={`${fmtDay(w.week)}: ${w.xp} XP`} className="flex-1 rounded-t bg-brand-500" style={{ height: `${Math.max(4, (w.xp / maxXp) * 100)}%` }} />)}
              </div>
            )}
          </div>
          <div>
            <div className="mb-2 font-semibold">Onde trava neste mês</div>
            {d.subjects.length === 0 ? <p className="text-ink-400">Sem respostas neste mês.</p> : (
              <ul className="space-y-2">
                {d.subjects.map((s) => (
                  <li key={s.subject}>
                    <div className="flex justify-between"><span>{s.subject}</span><span className="text-ink-400">{s.wrong} erros em {s.answered}</span></div>
                    <Progress value={s.answered ? s.wrong / s.answered : 0} color="danger" className="mt-1" />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <div className="mb-2 font-semibold">Atividades e simulados</div>
            <ul className="space-y-1">
              {d.activities.map((a, i) => (
                <li key={i} className="flex justify-between gap-2"><span>{termLabel(a.term)} · {a.title}</span><span className="text-ink-400">{a.grade != null ? `${fmtPts(a.grade)}${a.points ? ` de ${fmtPts(a.points)}` : ''}` : a.done ? 'feita' : 'pendente'}</span></li>
              ))}
              {d.exams.map((e, i) => (
                <li key={`e${i}`} className="flex justify-between gap-2"><span>Simulado · {e.title}</span><span className="text-ink-400">{e.correct != null ? `${e.correct}/${e.total}` : 'não fez'}</span></li>
              ))}
              {!d.activities.length && !d.exams.length && <li className="text-ink-400">Nada ainda.</li>}
            </ul>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Mapa de calor: aluno x matéria, cor pelo erro do mês. */
export function HeatmapSection({ classId }: { classId: string }) {
  const q = useQuery({ queryKey: ['cloud', 'heatmap', classId], queryFn: () => heatmap(classId) });
  const cells = q.data ?? [];
  const subjects = [...new Set(cells.map((c) => c.subject))].sort();
  const students = [...new Map(cells.map((c) => [c.userId, c.name])).entries()];
  const colors = ['bg-brand-500/30', 'bg-xp-500/40', 'bg-danger-500/40', 'bg-danger-500/80'];
  return (
    <section>
      <SectionTitle>Mapa de calor da turma (este mês)</SectionTitle>
      <Card>
        {q.isLoading ? <Spinner /> : !cells.length ? <p className="text-sm text-ink-400">Os quadradinhos aparecem quando os alunos responderem questões neste mês.</p> : (
          <div className="overflow-x-auto">
            <table className="text-xs">
              <thead><tr><th className="p-1" />{subjects.map((s) => <th key={s} className="max-w-24 truncate p-1 font-medium text-ink-300" title={s}>{s}</th>)}</tr></thead>
              <tbody>
                {students.map(([id, name]) => (
                  <tr key={id}>
                    <td className="truncate p-1 pr-3 text-sm">{name}</td>
                    {subjects.map((s) => {
                      const c = cells.find((x) => x.userId === id && x.subject === s);
                      const lvl = c ? heatLevel(c.answered, c.wrong) : null;
                      return <td key={s} className="p-0.5"><div title={c ? `${c.wrong} erros em ${c.answered}` : 'sem respostas'} className={cx('size-7 rounded', lvl == null ? 'bg-ink-800' : colors[lvl])} /></td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-ink-400">Verde: acerta quase tudo. Vermelho forte: erra mais da metade.</p>
          </div>
        )}
      </Card>
    </section>
  );
}

export function RankingSection({ board }: { board: ClassBoard }) {
  const list = board.ranking ?? [];
  return (
    <section>
      <SectionTitle>Ranking da turma (semana)</SectionTitle>
      <Card>
        {!board.rankingEnabled && <p className="mb-2 text-xs text-ink-400">Desligado para os alunos. Ligue em "Ranking da turma" acima.</p>}
        {list.length === 0 ? <p className="text-sm text-ink-400">Ninguém estudou ainda nesta semana.</p> : (
          <ol className="space-y-1 text-sm">
            {list.map((r, i) => <li key={r.userId} className="flex justify-between"><span>{i + 1}. {r.name}</span><span className="tabular-nums text-ink-300">{r.weekXp.toLocaleString('pt-BR')} XP</span></li>)}
          </ol>
        )}
      </Card>
    </section>
  );
}

const EMPTY_FORM = { id: null as string | null, title: '', kind: 'tarefa' as ActivityKind, description: '', due: '', points: '', term: '', essayTheme: '' };

/** Atividades e tarefas com prazo, notas por bimestre e boletim. */
export function ActivitiesSection({ classId, board }: { classId: string; board: ClassBoard }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [gradeFor, setGradeFor] = useState<Activity | null>(null);
  const [showBook, setShowBook] = useState(false);
  const pts = parseGrade(form.points);
  const save = useMutation({
    mutationFn: () => {
      if (pts === 'invalid') throw new Error('O valor precisa ser um número, como 10 ou 2,5.');
      return saveActivity({
        id: form.id, classId, title: form.title.trim() || kindLabel(form.kind), kind: form.kind, description: form.description, due: form.due || null,
        points: pts, term: form.term ? Number(form.term) : null, essayTheme: form.kind === 'redacao' ? form.essayTheme : null,
      });
    },
    onSuccess: async () => {
      setForm(EMPTY_FORM);
      await qc.invalidateQueries({ queryKey: ['cloud', 'board', classId] });
      toast(form.id ? 'Atividade salva.' : 'Atividade criada. Os alunos já veem em Turmas e no Início.');
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  const del = useMutation({ mutationFn: (id: string) => deleteActivity(id), onSuccess: () => qc.invalidateQueries({ queryKey: ['cloud', 'board', classId] }) });
  const autoTerm = termOf(form.due || today());
  const byTerm = TERMS.map((t) => ({ t, acts: board.activities.filter((a) => a.term === t) })).filter((x) => x.acts.length);

  return (
    <section>
      <SectionTitle action={board.gradesEnabled ? <Button size="sm" variant="secondary" onClick={() => setShowBook(true)}><FileSpreadsheet className="size-4" /> Boletim</Button> : undefined}>Atividades e tarefas</SectionTitle>
      <Card className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome"><Input value={form.title} maxLength={120} placeholder="Ex.: Lista de exercícios 3" onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label="Tipo">
            <Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as ActivityKind })}>
              {ACTIVITY_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
            </Select>
          </Field>
          <Field label="Prazo (opcional)" hint="O aluno é avisado no Início quando o prazo chega perto."><Input type="date" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} /></Field>
          <Field label="Vale quantos pontos (opcional)" hint={board.gradesEnabled ? 'Vazio: não vale nota.' : 'Só aparece para os alunos com "Notas" ligado.'}><Input inputMode="decimal" value={form.points} placeholder="Ex.: 10" onChange={(e) => setForm({ ...form, points: e.target.value })} /></Field>
          <Field label="Bimestre">
            <Select value={form.term} onChange={(e) => setForm({ ...form, term: e.target.value })}>
              <option value="">Automático pela data ({termLabel(autoTerm)})</option>
              {TERMS.map((t) => <option key={t} value={t}>{termLabel(t)}</option>)}
            </Select>
          </Field>
          {form.kind === 'redacao' && <Field label="Tema da redação"><Input value={form.essayTheme} maxLength={300} onChange={(e) => setForm({ ...form, essayTheme: e.target.value })} /></Field>}
        </div>
        <Field label="Instruções (opcional)"><Textarea rows={2} maxLength={2000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        <div className="flex gap-2">
          <Button loading={save.isPending} onClick={() => save.mutate()}><Plus className="size-4" /> {form.id ? 'Salvar atividade' : 'Criar atividade'}</Button>
          {form.id && <Button variant="ghost" onClick={() => setForm(EMPTY_FORM)}>Cancelar</Button>}
        </div>
      </Card>

      {byTerm.map(({ t, acts }) => (
        <div key={t} className="mt-4 space-y-2">
          <div className="text-sm font-semibold text-ink-200">{termLabel(t)}{board.gradesEnabled && ` · vale ${fmtPts(acts.reduce((s, a) => s + (a.points ?? 0), 0))} pontos`}</div>
          {acts.map((a) => (
            <Card key={a.id} className="flex flex-wrap items-center gap-2 !py-3">
              <div className="min-w-0 flex-1">
                <div className="font-medium">{a.title}</div>
                <div className="text-xs text-ink-400">{kindLabel(a.kind)}{a.due ? ` · prazo ${fmtDay(a.due)}` : ''}{a.points != null ? ` · vale ${fmtPts(a.points)}` : ''}</div>
              </div>
              <Badge>{a.doneCount ?? 0} de {board.members} {a.kind === 'redacao' ? 'entregaram' : 'fizeram'}</Badge>
              {(a.points != null || a.kind === 'redacao') && <Button size="sm" variant="secondary" onClick={() => setGradeFor(a)}><PenLine className="size-4" /> {a.kind === 'redacao' ? 'Redações e notas' : 'Notas'}</Button>}
              <Button size="sm" variant="ghost" onClick={() => setForm({ id: a.id, title: a.title, kind: a.kind, description: a.description, due: a.due ?? '', points: a.points == null ? '' : String(a.points).replace('.', ','), term: String(a.term), essayTheme: a.essayTheme ?? '' })}>Editar</Button>
              <button type="button" aria-label="Apagar atividade" className="p-1 text-ink-500 hover:text-danger-400" onClick={() => { if (confirm(`Apagar "${a.title}" e as notas dela?`)) del.mutate(a.id); }}><Trash2 className="size-4" /></button>
            </Card>
          ))}
        </div>
      ))}
      {gradeFor && <GradeModal classId={classId} activity={gradeFor} onClose={() => setGradeFor(null)} />}
      {showBook && <GradebookModal classId={classId} board={board} onClose={() => setShowBook(false)} />}
    </section>
  );
}

function GradeModal({ classId, activity, onClose }: { classId: string; activity: Activity; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const router = useAi();
  const cells = useQuery({ queryKey: ['cloud', 'gradebook', classId], queryFn: () => gradebook(classId) });
  const rows = (cells.data ?? []).filter((c) => c.activityId === activity.id);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [aiFor, setAiFor] = useState<Record<string, EssayGrade>>({});
  const save = useMutation({
    mutationFn: async (c: GradeCell) => {
      const g = parseGrade(draft[c.userId] ?? (c.grade == null ? '' : String(c.grade)));
      if (g === 'invalid') throw new Error('Nota inválida.');
      await setGrade(activity.id, c.userId, g, c.feedback);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['cloud'] }); toast('Nota salva.'); },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  const correct = useMutation({
    mutationFn: async (c: GradeCell) => {
      const res = await router.chat('essay', buildEssayRequest(activity.essayTheme ?? activity.title, c.essay ?? ''), { parse: (r) => parseEssayGrade(extractJson(r.text)) });
      return { id: c.userId, g: res.value };
    },
    onSuccess: ({ id, g }) => setAiFor((m) => ({ ...m, [id]: g })),
    onError: (e) => toast(aiErrorText(e), 'danger'),
  });
  return (
    <Modal open onClose={onClose} title={`${activity.title}${activity.points != null ? ` · vale ${fmtPts(activity.points)}` : ''}`} wide>
      {cells.isLoading ? <Spinner /> : !rows.length ? <p className="text-sm text-ink-400">Nenhum aluno na turma ainda.</p> : (
        <ul className="space-y-3">
          {rows.map((c) => {
            const ai = aiFor[c.userId] ?? (c.essayAi as EssayGrade | null);
            const suggestion = ai && activity.points ? Math.round((ai.total / 1000) * activity.points * 100) / 100 : null;
            return (
              <li key={c.userId} className="rounded-xl bg-ink-850 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1 font-medium">{c.name}</span>
                  {c.doneAt ? <Badge tone="brand">{activity.kind === 'redacao' ? 'entregou' : 'fez'}</Badge> : <Badge>pendente</Badge>}
                  {activity.points != null && (
                    <>
                      <Input aria-label={`Nota de ${c.name}`} className="!w-20" inputMode="decimal" value={draft[c.userId] ?? (c.grade == null ? '' : String(c.grade).replace('.', ','))} onChange={(e) => setDraft({ ...draft, [c.userId]: e.target.value })} />
                      <Button size="sm" loading={save.isPending && save.variables?.userId === c.userId} onClick={() => save.mutate(c)}>Salvar</Button>
                    </>
                  )}
                </div>
                {activity.kind === 'redacao' && c.essay && (
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer text-brand-400">Ler a redação</summary>
                    <p className="mt-2 whitespace-pre-wrap text-ink-200">{c.essay}</p>
                  </details>
                )}
                {activity.kind === 'redacao' && c.essay && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                    {ai ? (
                      <span className="text-ink-300"><Sparkles className="mr-1 inline size-3.5 text-xp-400" />IA: {ai.total} de 1000{ai.competencies?.length ? ` (${ai.competencies.map((x) => x.score).join(' · ')})` : ''}{suggestion != null ? `. Sugestão de nota: ${fmtPts(suggestion)}` : ''}</span>
                    ) : (
                      <Button size="sm" variant="secondary" loading={correct.isPending && correct.variables?.userId === c.userId} onClick={() => correct.mutate(c)}><Sparkles className="size-4" /> Corrigir com IA</Button>
                    )}
                    {suggestion != null && activity.points != null && <Button size="sm" variant="ghost" onClick={() => setDraft({ ...draft, [c.userId]: String(suggestion).replace('.', ',') })}>Usar sugestão</Button>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-3 text-xs text-ink-400">A IA só ajuda: a nota final é sua. Cada aluno vê só a própria nota.</p>
    </Modal>
  );
}

function GradebookModal({ classId, board, onClose }: { classId: string; board: ClassBoard; onClose: () => void }) {
  const toast = useToast();
  const cells = useQuery({ queryKey: ['cloud', 'gradebook', classId], queryFn: () => gradebook(classId) });
  const graded = board.activities.filter((a) => a.points != null);
  const students = [...new Map((cells.data ?? []).map((c) => [c.userId, c.name])).entries()];
  const exportCsv = async () => {
    const csv = gradebookCsv(board.activities, cells.data ?? []);
    const fileName = `boletim-${new Date().toISOString().slice(0, 10)}.csv`;
    try {
      if (isTauri) {
        const { invoke } = await import('@tauri-apps/api/core');
        const path = await invoke<string>('save_export', { fileName, contents: csv });
        toast(`Planilha salva em ${path}`);
        return;
      }
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e) {
      toast(String((e as Error)?.message ?? e), 'danger');
    }
  };
  return (
    <Modal open onClose={onClose} title="Boletim da turma" wide footer={<Button onClick={() => void exportCsv()}><Download className="size-4" /> Exportar planilha</Button>}>
      {cells.isLoading ? <Spinner /> : !graded.length ? <p className="text-sm text-ink-400">Crie atividades com valor para montar o boletim.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-ink-400"><th className="p-1.5">Aluno</th>{TERMS.filter((t) => graded.some((a) => a.term === t)).map((t) => <th key={t} className="p-1.5">{termLabel(t)}</th>)}</tr></thead>
            <tbody>
              {students.map(([id, name]) => {
                const totals = totalsByTerm(graded, (i) => (cells.data ?? []).find((c) => c.userId === id && c.activityId === graded[i]!.id)?.grade ?? null);
                return (
                  <tr key={id} className="border-t border-ink-700">
                    <td className="p-1.5">{name}</td>
                    {TERMS.filter((t) => graded.some((a) => a.term === t)).map((t) => {
                      const x = totals.find((y) => y.term === t);
                      return <td key={t} className="p-1.5 tabular-nums">{x && x.graded ? `${fmtPts(x.got)} de ${fmtPts(x.max)}` : '—'}</td>;
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-ink-400">O total conta só as atividades que já têm nota. A planilha abre no Excel e no Google Planilhas, para passar ao diário da escola.</p>
        </div>
      )}
    </Modal>
  );
}

/** Banco de aulas: o professor grava (no YouTube, Drive...) ou acha uma aula, cola o link e ela entra na trilha da matéria. */
export function LessonsSection({ classId, board }: { classId: string; board: ClassBoard }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({ subject: '', title: '', url: '' });
  const add = useMutation({
    mutationFn: () => saveLesson({ classId, subject: f.subject, title: f.title.trim() || 'Aula', url: f.url.trim() }),
    onSuccess: async () => { setF({ ...f, title: '', url: '' }); await qc.invalidateQueries({ queryKey: ['cloud', 'board', classId] }); toast('Aula adicionada à trilha.'); },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  const del = useMutation({ mutationFn: (id: string) => deleteLesson(id), onSuccess: () => qc.invalidateQueries({ queryKey: ['cloud', 'board', classId] }) });
  const tracks = lessonTracks(board.lessons);
  return (
    <section>
      <SectionTitle>Banco de aulas</SectionTitle>
      <Card className="space-y-3">
        <p className="text-sm text-ink-300">Grave sua aula (YouTube, Google Drive...) ou ache uma pronta e cole o link. As aulas de cada matéria viram uma trilha, na ordem em que você colocar.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Matéria"><Input value={f.subject} maxLength={80} placeholder="Ex.: Física" onChange={(e) => setF({ ...f, subject: e.target.value })} /></Field>
          <Field label="Nome da aula"><Input value={f.title} maxLength={160} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          <Field label="Link"><Input value={f.url} maxLength={500} placeholder="https://" onChange={(e) => setF({ ...f, url: e.target.value })} /></Field>
        </div>
        <Button size="sm" disabled={!f.url.trim()} loading={add.isPending} onClick={() => add.mutate()}><Link2 className="size-4" /> Adicionar aula</Button>
        {tracks.map((t) => (
          <div key={t.subject}>
            <div className="mb-1 text-sm font-semibold">{t.subject}</div>
            <ol className="space-y-1 text-sm">
              {t.lessons.map((l, i) => (
                <li key={l.id} className="flex items-center gap-2">
                  <span className="text-ink-400">{i + 1}.</span>
                  <a href={l.url} target="_blank" rel="noreferrer noopener" className="min-w-0 flex-1 truncate text-brand-400 hover:underline">{l.title}</a>
                  <button type="button" aria-label="Tirar aula" className="p-1 text-ink-500 hover:text-danger-400" onClick={() => del.mutate(l.id)}><Trash2 className="size-3.5" /></button>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </Card>
    </section>
  );
}

// ── Lado do aluno ─────────────────────────────────────────────────────────────

/** Na turma em que o aluno estuda: tarefas, notas (se o professor ligou), aulas e ranking da turma. */
export function StudentBoard({ classId }: { classId: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const board = useClassBoard(classId);
  const [essayFor, setEssayFor] = useState<Activity | null>(null);
  const done = useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) => markDone(id, on),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cloud'] }),
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  const b = board.data;
  if (!b) return null; // turma de antes da 0.2.3 no servidor, ou sem internet: não mostra nada a mais
  const acts = b.activities.filter((a) => a.kind !== 'simulado' || !a.examId);
  const graded = b.gradesEnabled ? b.activities.filter((a) => a.points != null) : [];
  const totals = totalsByTerm(graded, (i) => graded[i]!.myGrade);
  const tracks = lessonTracks(b.lessons);
  if (!acts.length && !tracks.length && !(b.ranking?.length)) return null;
  return (
    <div className="mt-4 space-y-4 border-t border-ink-700 pt-3">
      {acts.length > 0 && (
        <div>
          <div className="mb-1 text-sm font-semibold text-ink-200">Atividades da turma</div>
          <ul className="space-y-1.5">
            {acts.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-ink-800">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{a.title}</div>
                  <div className="text-xs text-ink-400">{kindLabel(a.kind)} · {termLabel(a.term)}{a.due ? ` · até ${fmtDay(a.due)}` : ''}{a.points != null ? ` · vale ${fmtPts(a.points)}` : ''}{a.description ? ` · ${a.description}` : ''}</div>
                  {a.myFeedback && <div className="text-xs text-ink-300">Professor: {a.myFeedback}</div>}
                </div>
                {a.myGrade != null && <Badge tone="brand">Nota {fmtPts(a.myGrade)}{a.points ? ` de ${fmtPts(a.points)}` : ''}</Badge>}
                {a.kind === 'redacao' ? (
                  <Button size="sm" variant={a.myEssay ? 'secondary' : 'primary'} disabled={a.myGrade != null} onClick={() => setEssayFor(a)}>{a.myEssay ? 'Reenviar' : 'Escrever'}</Button>
                ) : a.kind !== 'aula' && (
                  <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={!!a.myDoneAt} onChange={(e) => done.mutate({ id: a.id, on: e.target.checked })} /> Feita</label>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {totals.length > 0 && (
        <div>
          <div className="mb-1 text-sm font-semibold text-ink-200">Minhas notas</div>
          <div className="flex flex-wrap gap-2">
            {totals.map((t) => <Badge key={t.term}>{termLabel(t.term)}: {t.graded ? `${fmtPts(t.got)} de ${fmtPts(t.max)}` : 'sem nota ainda'}</Badge>)}
          </div>
          <p className="mt-1 text-xs text-ink-400">Só você e o professor veem suas notas.</p>
        </div>
      )}
      {tracks.length > 0 && (
        <div>
          <div className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-ink-200"><BookOpen className="size-4" /> Aulas da turma</div>
          {tracks.map((t) => (
            <div key={t.subject} className="mb-2">
              <div className="text-xs text-ink-400">{t.subject}</div>
              <ol className="space-y-0.5 text-sm">
                {t.lessons.map((l, i) => <li key={l.id}><a className="text-brand-400 hover:underline" href={l.url} target="_blank" rel="noreferrer noopener">{i + 1}. {l.title}</a></li>)}
              </ol>
            </div>
          ))}
        </div>
      )}
      {b.ranking && b.ranking.length > 0 && (
        <div>
          <div className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-ink-200"><Trophy className="size-4" /> Ranking da turma (semana)</div>
          <ol className="space-y-0.5 text-sm">
            {b.ranking.slice(0, 10).map((r, i) => <li key={r.userId} className={cx('flex justify-between', r.me && 'font-semibold text-brand-400')}><span>{i + 1}. {r.name}{r.me ? ' (você)' : ''}</span><span className="tabular-nums"><Flame className="mr-1 inline size-3.5" />{r.weekXp.toLocaleString('pt-BR')} XP</span></li>)}
          </ol>
        </div>
      )}
      {essayFor && <EssayModal activity={essayFor} onClose={() => setEssayFor(null)} />}
    </div>
  );
}

function EssayModal({ activity, onClose }: { activity: Activity; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const router = useAi();
  const [text, setText] = useState('');
  const send = useMutation({
    mutationFn: async () => {
      let ai: EssayGrade | null = null;
      try {
        ai = (await router.chat('essay', buildEssayRequest(activity.essayTheme ?? activity.title, text), { parse: (r) => parseEssayGrade(extractJson(r.text)) })).value;
      } catch {
        /* sem IA agora: entrega mesmo assim, o professor pode pedir a correção depois */
      }
      await submitEssay(activity.id, text, ai);
      return ai;
    },
    onSuccess: async (ai) => {
      await qc.invalidateQueries({ queryKey: ['cloud'] });
      toast(ai ? `Redação entregue. A IA deu ${ai.total} de 1000; a nota final é do professor.` : 'Redação entregue ao professor.');
      onClose();
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  return (
    <Modal open onClose={onClose} title={activity.title} wide footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button disabled={text.trim().length < 50} loading={send.isPending} onClick={() => send.mutate()}>Entregar</Button></>}>
      {activity.essayTheme && <p className="mb-2 text-sm text-ink-300">Tema: <b>{activity.essayTheme}</b></p>}
      <Textarea rows={14} maxLength={6000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Escreva sua redação aqui" />
      <p className="mt-2 text-xs text-ink-400">Ao entregar, a IA faz uma correção por competência para ajudar o professor. A redação da turma não conta no seu limite semanal.</p>
    </Modal>
  );
}
