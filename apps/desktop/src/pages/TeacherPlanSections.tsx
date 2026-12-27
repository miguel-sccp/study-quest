import { useState } from 'react';
import { inUserLang } from '../lib/aiLang';
import { ESSAY_LANG_NOTE } from '../lib/enem';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, BookOpen, Crown, Download, FileSpreadsheet, Flame, GraduationCap, Link2, Lock, Paperclip, PenLine, Plus, Trash2, Trophy } from 'lucide-react';
import { buildEssayRequest, extractJson, parseEssayGrade, type EssayGrade } from '@sq/core';
import { useAi, aiErrorText } from '../lib/ai';
import { isTauri } from '../platform/env';
import { openTeacherCheckout, PRICES, priceLabel } from '../lib/prices';
import {
  ACTIVITY_KINDS, ENGAGEMENT_LABEL, TERMS, classBoard, classEngagement, deleteActivity, deleteLesson, fmtPts, gradebook, gradebookCsv, heatLevel, heatmap,
  activityMode, inactiveStudents, kindLabel, lessonTracks, markDone, parseGrade, submitEssay, saveActivity, saveLesson, setClassSettings, setEngagement, setGrade, studentReport, termLabel, termOf,
  totalsByTerm, type Activity, type ActivityKind, type ClassBoard, type Engagement, type GradeCell,
} from '../lib/teacherPlan';
import { WORK_FILE_ACCEPT, openWorkFile, removeClassWorkFiles, sendWorkFile, workFileOf, workFileProblem } from '../lib/workFile';
import { myClassExams, type ClassMemberStats } from '../lib/teacher';
import { useStartClassExam } from '../ui/useStartClassExam';
import { useOpenClassTrack } from '../ui/useOpenClassTrack';
import { listClassTracks } from '../lib/cloud';
import { Badge, Button, Card, Field, Input, Modal, Progress, SectionTitle, Select, Spinner, Textarea, cx, useToast } from '../ui/kit';
import { fmtDate, fmtNum, t, tk, tn } from '../lib/i18n';

const fmtDay = (d: string) => fmtDate(d.slice(0, 10), { day: 'numeric', month: 'short' });
const today = () => new Date().toISOString().slice(0, 10);

export const TEACHER_FEATURES = [
  tk('Turmas sem limite e sem limite de alunos'),
  tk('Atividades com nota (trabalho, prova...) somadas por bimestre'),
  tk('Tarefas com prazo: o app avisa o aluno'),
  tk('Simulado com as suas próprias questões'),
  tk('Redações da turma corrigidas com ajuda da IA'),
  tk('Relatório por aluno e mapa de calor da turma'),
  tk('Ranking só da turma e alerta de quem sumiu'),
  tk('Exportar o boletim em planilha'),
  tk('Banco de aulas: cole links e vira trilha'),
  tk('Alunos usam a IA com o limite do Premium, de graça'),
];

/** Para quem ainda não tem o plano Professor: o que vem nele e o botão de assinar (teste grátis enquanto a venda não liga). */
export function TeacherPlanUpsell() {
  return (
    <Card className="space-y-3 border border-xp-500/40">
      <div className="flex items-center gap-2 font-semibold"><GraduationCap className="size-5 text-xp-400" /> {t('Plano Professor')}</div>
      <p className="text-sm text-ink-300">{t('Com o plano Professor você ganha tudo isto. Os alunos continuam de graça.')}</p>
      <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
        {TEACHER_FEATURES.map((f) => <li key={f} className="flex gap-2"><Lock className="mt-0.5 size-3.5 shrink-0 text-ink-500" />{t(f)}</li>)}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => openTeacherCheckout()}><Crown className="size-4" /> {t('Assinar Professor · {preco} por mês', { preco: priceLabel(PRICES.professor.month) })}</Button>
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
      {row(t('Notas no estilo boletim'), t('As atividades com valor somam a nota de cada aluno por bimestre. Cada aluno vê só as dele. Desligado, as notas ficam escondidas dos alunos.'), board.gradesEnabled, () => save.mutate({ g: !board.gradesEnabled, r: board.rankingEnabled }))}
      {row(t('Ranking da turma'), t('Os alunos veem o XP da semana dos colegas da turma.'), board.rankingEnabled, () => save.mutate({ g: board.gradesEnabled, r: !board.rankingEnabled }))}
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
      <SectionTitle>{t('Alunos')}</SectionTitle>
      <Card className="space-y-3">
        {gone.length > 0 && (
          <div className="flex gap-2 rounded-xl bg-danger-500/10 px-3 py-2 text-sm text-danger-300">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>{tn(gone.length, '{n} aluno não estuda há 7 dias ou mais: {nomes}.', '{n} alunos não estudam há 7 dias ou mais: {nomes}.', { nomes: gone.map((m) => m.name || t('Aluno')).join(', ') })}</span>
          </div>
        )}
        {members.length === 0 ? <p className="text-sm text-ink-400">{t('Nenhum aluno ainda.')}</p> : (
          <ul className="divide-y divide-ink-700 overflow-hidden rounded-lg border border-ink-700 bg-folha">
            {members.map((m) => (
              <li key={m.userId} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                <button type="button" className="min-w-0 flex-1 truncate text-left font-medium hover:text-brand-400" onClick={() => onOpen(m.userId)}>{m.name || (m.username ? `@${m.username}` : t('Aluno'))}</button>
                <Select aria-label={t('Empenho (só você vê)')} className="!w-auto !py-1 text-sm" value={eng.data?.get(m.userId) ?? 'sem_opiniao'} onChange={(e) => set.mutate({ u: m.userId, v: e.target.value as Engagement })}>
                  {(Object.keys(ENGAGEMENT_LABEL) as Engagement[]).map((k) => <option key={k} value={k}>{t(ENGAGEMENT_LABEL[k])}</option>)}
                </Select>
                <Button size="sm" variant="ghost" onClick={() => onOpen(m.userId)}>{t('Relatório')}</Button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-ink-400">{t('O empenho é uma anotação sua: o aluno nunca vê.')}</p>
      </Card>
    </section>
  );
}

export function StudentReportModal({ classId, userId, onClose }: { classId: string; userId: string | null; onClose: () => void }) {
  const r = useQuery({ queryKey: ['cloud', 'student-report', classId, userId], enabled: !!userId, queryFn: () => studentReport(classId, userId!) });
  const d = r.data;
  const maxXp = Math.max(1, ...(d?.weeks.map((w) => w.xp) ?? [1]));
  return (
    <Modal open={!!userId} onClose={onClose} title={d ? t('Relatório de {nome}', { nome: d.name }) : t('Relatório')} wide>
      {r.isLoading || !d ? <Spinner /> : (
        <div className="space-y-5 text-sm">
          <p className="text-ink-400">{d.lastSeen ? t('Estudou pela última vez em {data}.', { data: fmtDay(d.lastSeen) }) : t('Ainda não estudou com o app conectado.')}</p>
          <div>
            <div className="mb-2 font-semibold">{t('XP por semana (8 semanas)')}</div>
            {d.weeks.length === 0 ? <p className="text-ink-400">{t('Sem estudo registrado.')}</p> : (
              <div className="flex h-24 items-end gap-1.5">
                {d.weeks.map((w) => <div key={w.week} title={t('{data}: {xp} XP', { data: fmtDay(w.week), xp: w.xp })} className="flex-1 rounded-t bg-brand-500" style={{ height: `${Math.max(4, (w.xp / maxXp) * 100)}%` }} />)}
              </div>
            )}
          </div>
          <div>
            <div className="mb-2 font-semibold">{t('Onde trava neste mês')}</div>
            {d.subjects.length === 0 ? <p className="text-ink-400">{t('Sem respostas neste mês.')}</p> : (
              <ul className="space-y-2">
                {d.subjects.map((s) => (
                  <li key={s.subject}>
                    <div className="flex justify-between"><span>{s.subject}</span><span className="text-ink-400">{t('{erros} erros em {respostas}', { erros: s.wrong, respostas: s.answered })}</span></div>
                    <Progress value={s.answered ? s.wrong / s.answered : 0} color="danger" className="mt-1" />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <div className="mb-2 font-semibold">{t('Atividades e simulados')}</div>
            <ul className="space-y-1">
              {d.activities.map((a, i) => (
                <li key={i} className="flex justify-between gap-2"><span>{termLabel(a.term)} · {a.title}</span><span className="text-ink-400">{a.grade != null ? (a.points ? t('{nota} de {total}', { nota: fmtPts(a.grade), total: fmtPts(a.points) }) : fmtPts(a.grade)) : a.done ? t('feita') : t('pendente')}</span></li>
              ))}
              {d.exams.map((e, i) => (
                <li key={`e${i}`} className="flex justify-between gap-2"><span>{t('Simulado')} · {e.title}</span><span className="text-ink-400">{e.correct != null ? `${e.correct}/${e.total}` : t('não fez')}</span></li>
              ))}
              {!d.activities.length && !d.exams.length && <li className="text-ink-400">{t('Nada ainda.')}</li>}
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
      <SectionTitle>{t('Mapa de calor da turma (este mês)')}</SectionTitle>
      <Card>
        {q.isLoading ? <Spinner /> : !cells.length ? <p className="text-sm text-ink-400">{t('Os quadradinhos aparecem quando os alunos responderem questões neste mês.')}</p> : (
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
                      return <td key={s} className="p-0.5"><div title={c ? t('{erros} erros em {respostas}', { erros: c.wrong, respostas: c.answered }) : t('sem respostas')} className={cx('size-7 rounded', lvl == null ? 'bg-ink-800' : colors[lvl])} /></td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-ink-400">{t('Verde: acerta quase tudo. Vermelho forte: erra mais da metade.')}</p>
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
      <SectionTitle>{t('Ranking da turma (semana)')}</SectionTitle>
      <Card>
        {!board.rankingEnabled && <p className="mb-2 text-xs text-ink-400">{t('Desligado para os alunos. Ligue em "Ranking da turma" acima.')}</p>}
        {list.length === 0 ? <p className="text-sm text-ink-400">{t('Ninguém estudou ainda nesta semana.')}</p> : (
          <ol className="space-y-1 text-sm">
            {list.map((r, i) => <li key={r.userId} className="flex justify-between"><span>{i + 1}. {r.name}</span><span className="tabular-nums text-ink-300">{t('{xp} XP', { xp: fmtNum(r.weekXp) })}</span></li>)}
          </ol>
        )}
      </Card>
    </section>
  );
}

const EMPTY_FORM = { id: null as string | null, title: '', kind: 'tarefa' as ActivityKind, description: '', due: '', points: '', term: '', essayTheme: '', examId: '', trackId: '' };
/** Tipos que o aluno faz dentro do app com as questões de um simulado da turma (nota automática). */
const EXAM_KINDS: ActivityKind[] = ['prova', 'simulado'];

/** Atividades e tarefas com prazo, notas por bimestre e boletim. */
export function ActivitiesSection({ classId, board }: { classId: string; board: ClassBoard }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [gradeFor, setGradeFor] = useState<Activity | null>(null);
  const [showBook, setShowBook] = useState(false);
  const pts = parseGrade(form.points);
  const classExams = useQuery({ queryKey: ['cloud', 'class-exams'], queryFn: myClassExams });
  const examOptions = (classExams.data ?? []).filter((e) => e.classId === classId && e.isOwner);
  const classTracks = useQuery({ queryKey: ['cloud', 'tracks', classId], queryFn: () => listClassTracks([classId]) });
  const save = useMutation({
    mutationFn: () => {
      if (pts === 'invalid') throw new Error(t('O valor precisa ser um número, como 10 ou 2,5.'));
      return saveActivity({
        id: form.id, classId, title: form.title.trim() || kindLabel(form.kind), kind: form.kind, description: form.description, due: form.due || null,
        points: pts, term: form.term ? Number(form.term) : null, essayTheme: form.kind === 'redacao' ? form.essayTheme : null,
        examId: EXAM_KINDS.includes(form.kind) && form.examId ? form.examId : null,
        trackId: form.kind === 'trilha' && form.trackId ? form.trackId : null,
      });
    },
    onSuccess: async () => {
      setForm(EMPTY_FORM);
      await qc.invalidateQueries({ queryKey: ['cloud', 'board', classId] });
      toast(form.id ? t('Atividade salva.') : t('Atividade criada. Os alunos já veem em Turmas e no Início.'));
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  const del = useMutation({ mutationFn: async (id: string) => { await removeClassWorkFiles(classId, id).catch(() => {}); await deleteActivity(id); }, onSuccess: () => qc.invalidateQueries({ queryKey: ['cloud', 'board', classId] }) });
  const autoTerm = termOf(form.due || today());
  const byTerm = TERMS.map((tm) => ({ tm, acts: board.activities.filter((a) => a.term === tm) })).filter((x) => x.acts.length);

  return (
    <section>
      <SectionTitle action={board.gradesEnabled ? <Button size="sm" variant="secondary" onClick={() => setShowBook(true)}><FileSpreadsheet className="size-4" /> {t('Boletim')}</Button> : undefined}>{t('Atividades e tarefas')}</SectionTitle>
      <Card className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('Nome')}><Input value={form.title} maxLength={120} placeholder={t('Ex.: Lista de exercícios 3')} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label={t('Tipo')}>
            <Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as ActivityKind })}>
              {ACTIVITY_KINDS.map((k) => <option key={k.id} value={k.id}>{t(k.label)}</option>)}
            </Select>
          </Field>
          <Field label={t('Prazo (opcional)')} hint={t('O aluno é avisado no Início quando o prazo chega perto.')}><Input type="date" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} /></Field>
          <Field label={t('Vale quantos pontos (opcional)')} hint={board.gradesEnabled ? t('Vazio: não vale nota.') : t('Só aparece para os alunos com "Notas" ligado.')}><Input inputMode="decimal" value={form.points} placeholder={t('Ex.: 10')} onChange={(e) => setForm({ ...form, points: e.target.value })} /></Field>
          <Field label={t('Bimestre')}>
            <Select value={form.term} onChange={(e) => setForm({ ...form, term: e.target.value })}>
              <option value="">{t('Automático pela data ({bimestre})', { bimestre: termLabel(autoTerm) })}</option>
              {TERMS.map((tm) => <option key={tm} value={tm}>{termLabel(tm)}</option>)}
            </Select>
          </Field>
          {form.kind === 'redacao' && <Field label={t('Tema da redação')}><Input value={form.essayTheme} maxLength={300} onChange={(e) => setForm({ ...form, essayTheme: e.target.value })} /></Field>}
          {EXAM_KINDS.includes(form.kind) && (
            <Field label={t('Questões (o aluno faz no app)')} hint={examOptions.length ? t('Com valor em pontos, a nota sai sozinha pelos acertos.') : t('Crie as questões em "Simulados da turma", mais abaixo, e escolha aqui.')}>
              <Select value={form.examId} onChange={(e) => setForm({ ...form, examId: e.target.value })}>
                <option value="">{t('Nenhuma: o aluno só marca como feita')}</option>
                {examOptions.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
              </Select>
            </Field>
          )}
          {form.kind === 'trilha' && (
            <Field label={t('Trilha da turma (o aluno estuda no app)')} hint={(classTracks.data ?? []).length ? undefined : t('Publique uma trilha nesta turma em Turmas e escolha aqui.')}>
              <Select value={form.trackId} onChange={(e) => setForm({ ...form, trackId: e.target.value, title: form.title || (classTracks.data?.find((x) => x.id === e.target.value)?.title ?? '') })}>
                <option value="">—</option>
                {(classTracks.data ?? []).map((tr) => <option key={tr.id} value={tr.id}>{tr.title}</option>)}
              </Select>
            </Field>
          )}
          {activityMode({ kind: form.kind, examId: form.examId || null, trackId: form.trackId || null }) === 'entrega' && <p className="self-end text-xs text-ink-400 sm:col-span-2">{t('O aluno faz e entrega a resposta escrita dentro do app (pode colar o link de um arquivo). Você lê, dá a nota e comenta em Entregas e notas.')}</p>}
        </div>
        <Field label={t('Instruções (opcional)')}><Textarea rows={2} maxLength={2000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        <div className="flex gap-2">
          <Button loading={save.isPending} onClick={() => save.mutate()}><Plus className="size-4" /> {form.id ? t('Salvar atividade') : t('Criar atividade')}</Button>
          {form.id && <Button variant="ghost" onClick={() => setForm(EMPTY_FORM)}>{t('Cancelar')}</Button>}
        </div>
      </Card>

      {byTerm.map(({ tm, acts }) => (
        <div key={tm} className="mt-4 space-y-2">
          <div className="text-sm font-semibold text-ink-200">{termLabel(tm)}{board.gradesEnabled && acts.some((a) => a.points) && <> · {t('vale {pontos} pontos', { pontos: fmtPts(acts.reduce((s, a) => s + (a.points ?? 0), 0)) })}</>}</div>
          {acts.map((a) => (
            <Card key={a.id} className="flex flex-wrap items-center gap-2 !py-3">
              {/* No celular o nome ocupa a linha inteira e os botões vão para baixo (antes o nome virava uma coluna de letras). */}
              <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                <div className="break-words font-medium">{a.title}</div>
                <div className="text-xs text-ink-400">{kindLabel(a.kind)}{activityMode(a) !== 'aula' && <> · {t('feita no app')}</>}{a.due && <> · {t('prazo {data}', { data: fmtDay(a.due) })}</>}{a.points != null && <> · {t('vale {pontos}', { pontos: fmtPts(a.points) })}</>}</div>
              </div>
              <Badge>{activityMode(a) === 'redacao' || activityMode(a) === 'entrega' ? t('{a} de {b} entregaram', { a: a.doneCount ?? 0, b: board.members }) : t('{a} de {b} fizeram', { a: a.doneCount ?? 0, b: board.members })}</Badge>
              {(a.points != null || activityMode(a) === 'redacao' || activityMode(a) === 'entrega') && <Button size="sm" variant="secondary" onClick={() => setGradeFor(a)}><PenLine className="size-4" /> {activityMode(a) === 'redacao' ? t('Redações e notas') : activityMode(a) === 'entrega' ? t('Entregas e notas') : t('Notas')}</Button>}
              <Button size="sm" variant="ghost" onClick={() => setForm({ id: a.id, title: a.title, kind: a.kind, description: a.description, due: a.due ?? '', points: a.points == null ? '' : String(a.points).replace('.', ','), term: String(a.term), essayTheme: a.essayTheme ?? '', examId: a.examId ?? '', trackId: a.trackId ?? '' })}>{t('Editar')}</Button>
              <button type="button" aria-label={t('Apagar atividade')} className="p-1 text-ink-500 hover:text-danger-400" onClick={() => { if (confirm(t('Apagar "{titulo}" e as notas dela?', { titulo: a.title }))) del.mutate(a.id); }}><Trash2 className="size-4" /></button>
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
      if (g === 'invalid') throw new Error(t('Nota inválida.'));
      await setGrade(activity.id, c.userId, g, c.feedback);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['cloud'] }); toast(t('Nota salva.')); },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  const correct = useMutation({
    mutationFn: async (c: GradeCell) => {
      const res = await router.chat('essay', inUserLang(buildEssayRequest(activity.essayTheme ?? activity.title, c.essay ?? ''), ESSAY_LANG_NOTE), { parse: (r) => parseEssayGrade(extractJson(r.text)) });
      return { id: c.userId, g: res.value };
    },
    onSuccess: ({ id, g }) => setAiFor((m) => ({ ...m, [id]: g })),
    onError: (e) => toast(aiErrorText(e), 'danger'),
  });
  return (
    <Modal open onClose={onClose} title={activity.points != null ? t('{titulo} · vale {pontos}', { titulo: activity.title, pontos: fmtPts(activity.points) }) : activity.title} wide>
      {cells.isLoading ? <Spinner /> : !rows.length ? <p className="text-sm text-ink-400">{t('Nenhum aluno na turma ainda.')}</p> : (
        <ul className="space-y-3">
          {rows.map((c) => {
            const ai = aiFor[c.userId] ?? (c.essayAi as EssayGrade | null);
            const suggestion = ai && activity.points ? Math.round((ai.total / 1000) * activity.points * 100) / 100 : null;
            return (
              <li key={c.userId} className="rounded-xl bg-ink-850 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1 font-medium">{c.name}</span>
                  {c.doneAt ? <Badge tone="brand">{activityMode(activity) === 'redacao' || activityMode(activity) === 'entrega' ? t('entregou') : t('fez')}</Badge> : <Badge>{t('pendente')}</Badge>}
                  {activity.points != null && (
                    <>
                      <Input aria-label={t('Nota de {nome}', { nome: c.name })} className="!w-20" inputMode="decimal" value={draft[c.userId] ?? (c.grade == null ? '' : String(c.grade).replace('.', ','))} onChange={(e) => setDraft({ ...draft, [c.userId]: e.target.value })} />
                      <Button size="sm" loading={save.isPending && save.variables?.userId === c.userId} onClick={() => save.mutate(c)}>{t('Salvar')}</Button>
                    </>
                  )}
                </div>
                {c.essay && (
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer text-brand-400">{activity.kind === 'redacao' ? t('Ler a redação') : t('Ler a entrega')}</summary>
                    <p className="mt-2 whitespace-pre-wrap text-ink-200">{c.essay}</p>
                  </details>
                )}
                {activityMode(activity) === 'entrega' && c.essay && <WorkFileLink activityId={activity.id} userId={c.userId} />}
                {activity.kind === 'redacao' && c.essay && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                    {ai ? (
                      <span className="text-ink-300">{t('IA: {nota} de 1000', { nota: ai.total })}{ai.competencies?.length ? ` (${ai.competencies.map((x) => x.score).join(' · ')})` : ''}{suggestion != null && <>. {t('Sugestão de nota: {nota}', { nota: fmtPts(suggestion) })}</>}</span>
                    ) : (
                      <Button size="sm" variant="secondary" loading={correct.isPending && correct.variables?.userId === c.userId} onClick={() => correct.mutate(c)}>{t('Corrigir com IA')}</Button>
                    )}
                    {suggestion != null && activity.points != null && <Button size="sm" variant="ghost" onClick={() => setDraft({ ...draft, [c.userId]: String(suggestion).replace('.', ',') })}>{t('Usar sugestão')}</Button>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-3 text-xs text-ink-400">{t('A IA só ajuda: a nota final é sua. Cada aluno vê só a própria nota.')}</p>
    </Modal>
  );
}

/** Botão que abre o arquivo entregue pelo aluno (some quando ele entregou só texto). */
function WorkFileLink({ activityId, userId }: { activityId: string; userId: string }) {
  const toast = useToast();
  const file = useQuery({ queryKey: ['cloud', 'work-file', activityId, userId], queryFn: () => workFileOf(activityId, userId) });
  const open = useMutation({ mutationFn: () => openWorkFile(file.data!), onError: (e) => toast((e as Error).message, 'danger') });
  if (!file.data) return null;
  return <Button size="sm" variant="secondary" className="mt-2 max-w-full" loading={open.isPending} onClick={() => open.mutate()}><Paperclip className="size-4 shrink-0" /> <span className="truncate">{file.data.name}</span></Button>;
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
        toast(t('Planilha salva em {caminho}', { caminho: path }));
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
    <Modal open onClose={onClose} title={t('Boletim da turma')} wide footer={<Button onClick={() => void exportCsv()}><Download className="size-4" /> {t('Exportar planilha')}</Button>}>
      {cells.isLoading ? <Spinner /> : !graded.length ? <p className="text-sm text-ink-400">{t('Crie atividades com valor para montar o boletim.')}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-ink-400"><th className="p-1.5">{t('Aluno')}</th>{TERMS.filter((tm) => graded.some((a) => a.term === tm)).map((tm) => <th key={tm} className="p-1.5">{termLabel(tm)}</th>)}</tr></thead>
            <tbody>
              {students.map(([id, name]) => {
                const totals = totalsByTerm(graded, (i) => (cells.data ?? []).find((c) => c.userId === id && c.activityId === graded[i]!.id)?.grade ?? null);
                return (
                  <tr key={id} className="border-t border-ink-700">
                    <td className="p-1.5">{name}</td>
                    {TERMS.filter((tm) => graded.some((a) => a.term === tm)).map((tm) => {
                      const x = totals.find((y) => y.term === tm);
                      return <td key={tm} className="p-1.5 tabular-nums">{x && x.graded ? t('{nota} de {total}', { nota: fmtPts(x.got), total: fmtPts(x.max) }) : '—'}</td>;
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-ink-400">{t('O total conta só as atividades que já têm nota. A planilha abre no Excel e no Google Planilhas, para passar ao diário da escola.')}</p>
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
    mutationFn: () => saveLesson({ classId, subject: f.subject, title: f.title.trim() || t('Aula'), url: f.url.trim() }),
    onSuccess: async () => { setF({ ...f, title: '', url: '' }); await qc.invalidateQueries({ queryKey: ['cloud', 'board', classId] }); toast(t('Aula adicionada à trilha.')); },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  const del = useMutation({ mutationFn: (id: string) => deleteLesson(id), onSuccess: () => qc.invalidateQueries({ queryKey: ['cloud', 'board', classId] }) });
  const tracks = lessonTracks(board.lessons);
  return (
    <section>
      <SectionTitle>{t('Banco de aulas')}</SectionTitle>
      <Card className="space-y-3">
        <p className="text-sm text-ink-300">{t('Grave sua aula (YouTube, Google Drive...) ou ache uma pronta e cole o link. As aulas de cada matéria viram uma trilha, na ordem em que você colocar.')}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t('Matéria')}><Input value={f.subject} maxLength={80} placeholder={t('Ex.: Física')} onChange={(e) => setF({ ...f, subject: e.target.value })} /></Field>
          <Field label={t('Nome da aula')}><Input value={f.title} maxLength={160} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          <Field label={t('Link')}><Input value={f.url} maxLength={500} placeholder="https://" onChange={(e) => setF({ ...f, url: e.target.value })} /></Field>
        </div>
        <Button size="sm" disabled={!f.url.trim()} loading={add.isPending} onClick={() => add.mutate()}><Link2 className="size-4" /> {t('Adicionar aula')}</Button>
        {tracks.map((trk) => (
          <div key={trk.subject}>
            <div className="mb-1 text-sm font-semibold">{trk.subject}</div>
            <ol className="space-y-1 text-sm">
              {trk.lessons.map((l, i) => (
                <li key={l.id} className="flex items-center gap-2">
                  <span className="text-ink-400">{i + 1}.</span>
                  <a href={l.url} target="_blank" rel="noreferrer noopener" className="min-w-0 flex-1 truncate text-brand-400 hover:underline">{l.title}</a>
                  <button type="button" aria-label={t('Tirar aula')} className="p-1 text-ink-500 hover:text-danger-400" onClick={() => del.mutate(l.id)}><Trash2 className="size-3.5" /></button>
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
export function StudentBoard({ classId, className }: { classId: string; className: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const board = useClassBoard(classId);
  const [essayFor, setEssayFor] = useState<Activity | null>(null);
  const [workFor, setWorkFor] = useState<Activity | null>(null);
  const { start, status } = useStartClassExam();
  const openTrack = useOpenClassTrack(classId, className);
  const done = useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) => markDone(id, on),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cloud'] }),
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  const b = board.data;
  if (!b) return null; // turma de antes da 0.2.3 no servidor, ou sem internet: não mostra nada a mais
  // Prova ou simulado com questões aparece aqui com o botão Fazer (e some da lista de simulados).
  const acts = b.activities;
  const graded = b.gradesEnabled ? b.activities.filter((a) => a.points != null) : [];
  const totals = totalsByTerm(graded, (i) => graded[i]!.myGrade);
  const tracks = lessonTracks(b.lessons);
  if (!acts.length && !tracks.length && !(b.ranking?.length)) return null;
  return (
    <div className="mt-4 space-y-4 border-t border-ink-700 pt-3">
      {acts.length > 0 && (
        <div>
          <div className="mb-1 text-sm font-semibold text-ink-200">{t('Atividades da turma')}</div>
          <ul className="space-y-1.5">
            {acts.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-ink-800">
                <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                  <div className="break-words text-sm font-medium">{a.title}</div>
                  <div className="text-xs text-ink-400">{kindLabel(a.kind)} · {termLabel(a.term)}{a.due && <> · {t('até {data}', { data: fmtDay(a.due) })}</>}{a.points != null && <> · {t('vale {pontos}', { pontos: fmtPts(a.points) })}</>}{a.description ? ` · ${a.description}` : ''}</div>
                  {a.myFeedback && <div className="text-xs text-ink-300">{t('Professor: {comentario}', { comentario: a.myFeedback })}</div>}
                </div>
                {a.myGrade != null && <Badge tone="brand">{a.points ? t('Nota {nota} de {total}', { nota: fmtPts(a.myGrade), total: fmtPts(a.points) }) : t('Nota {nota}', { nota: fmtPts(a.myGrade) })}</Badge>}
                {activityMode(a) === 'questoes' && status(a.examId!).exists ? (() => {
                  const st = status(a.examId!);
                  return st.done
                    ? <Badge tone="brand">{t('Feito · {acertos}/{total}', { acertos: st.done.correct, total: st.done.total })}</Badge>
                    : <Button size="sm" loading={start.isPending && start.variables === a.examId} onClick={() => start.mutate(a.examId!)}>{st.started ? t('Continuar') : t('Fazer no app')}</Button>;
                })() : a.kind === 'redacao' ? (
                  <Button size="sm" variant={a.myEssay ? 'secondary' : 'primary'} disabled={a.myGrade != null} onClick={() => setEssayFor(a)}>{a.myEssay ? t('Reenviar') : t('Escrever')}</Button>
                ) : activityMode(a) === 'trilha' ? (
                  <>
                    <Button size="sm" loading={openTrack.isPending && openTrack.variables === a.trackId} onClick={() => openTrack.mutate(a.trackId!)}><BookOpen className="size-4" /> {t('Estudar no app')}</Button>
                    <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={!!a.myDoneAt} onChange={(e) => done.mutate({ id: a.id, on: e.target.checked })} /> {t('Feita')}</label>
                  </>
                ) : activityMode(a) !== 'aula' && (
                  // Tarefa, trabalho, lista, prova sem questões e o resto: o aluno faz e entrega a resposta escrita no app.
                  <Button size="sm" variant={a.myEssay ? 'secondary' : 'primary'} disabled={a.myGrade != null} onClick={() => setWorkFor(a)}>{a.myEssay ? t('Reenviar') : t('Fazer no app')}</Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {totals.length > 0 && (
        <div>
          <div className="mb-1 text-sm font-semibold text-ink-200">{t('Minhas notas')}</div>
          <div className="flex flex-wrap gap-2">
            {totals.map((tt) => <Badge key={tt.term}>{termLabel(tt.term)}: {tt.graded ? t('{nota} de {total}', { nota: fmtPts(tt.got), total: fmtPts(tt.max) }) : t('sem nota ainda')}</Badge>)}
          </div>
          <p className="mt-1 text-xs text-ink-400">{t('Só você e o professor veem suas notas.')}</p>
        </div>
      )}
      {tracks.length > 0 && (
        <div>
          <div className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-ink-200"><BookOpen className="size-4" /> {t('Aulas da turma')}</div>
          {tracks.map((trk) => (
            <div key={trk.subject} className="mb-2">
              <div className="text-xs text-ink-400">{trk.subject}</div>
              <ol className="space-y-0.5 text-sm">
                {trk.lessons.map((l, i) => <li key={l.id}><a className="text-brand-400 hover:underline" href={l.url} target="_blank" rel="noreferrer noopener">{i + 1}. {l.title}</a></li>)}
              </ol>
            </div>
          ))}
        </div>
      )}
      {b.ranking && b.ranking.length > 0 && (
        <div>
          <div className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-ink-200"><Trophy className="size-4" /> {t('Ranking da turma (semana)')}</div>
          <ol className="space-y-0.5 text-sm">
            {b.ranking.slice(0, 10).map((r, i) => <li key={r.userId} className={cx('flex justify-between', r.me && 'font-semibold text-brand-400')}><span>{i + 1}. {r.name}{r.me && <> {t('(você)')}</>}</span><span className="tabular-nums"><Flame className="mr-1 inline size-3.5" />{t('{xp} XP', { xp: fmtNum(r.weekXp) })}</span></li>)}
          </ol>
        </div>
      )}
      {essayFor && <EssayModal activity={essayFor} onClose={() => setEssayFor(null)} />}
      {workFor && <WorkModal activity={workFor} onClose={() => setWorkFor(null)} />}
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
        ai = (await router.chat('essay', inUserLang(buildEssayRequest(activity.essayTheme ?? activity.title, text), ESSAY_LANG_NOTE), { parse: (r) => parseEssayGrade(extractJson(r.text)) })).value;
      } catch {
        /* sem IA agora: entrega mesmo assim, o professor pode pedir a correção depois */
      }
      await submitEssay(activity.id, text, ai);
      return ai;
    },
    onSuccess: async (ai) => {
      await qc.invalidateQueries({ queryKey: ['cloud'] });
      toast(ai ? t('Redação entregue. A IA deu {nota} de 1000; a nota final é do professor.', { nota: ai.total }) : t('Redação entregue ao professor.'));
      onClose();
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  return (
    <Modal open onClose={onClose} title={activity.title} wide footer={<><Button variant="secondary" onClick={onClose}>{t('Cancelar')}</Button><Button disabled={text.trim().length < 50} loading={send.isPending} onClick={() => send.mutate()}>{t('Entregar')}</Button></>}>
      {activity.essayTheme && <p className="mb-2 text-sm text-ink-300">{t('Tema:')} <b>{activity.essayTheme}</b></p>}
      <Textarea rows={14} maxLength={6000} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Escreva sua redação aqui')} />
      <p className="mt-2 text-xs text-ink-400">{t('Ao entregar, a IA faz uma correção por competência para ajudar o professor. A redação da turma não conta no seu limite semanal.')}</p>
    </Modal>
  );
}

/** Entrega do trabalho dentro do app: texto, arquivo ou os dois. Pode reenviar até o professor dar a nota. */
function WorkModal({ activity, onClose }: { activity: Activity; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const problem = file ? workFileProblem(file) : null;
  const ready = file ? !problem : text.trim().length >= 5;
  const send = useMutation({
    mutationFn: async () => {
      if (file) await sendWorkFile(activity.id, file);
      await submitEssay(activity.id, text.trim().length >= 5 ? text : t('Arquivo entregue: {nome}', { nome: file!.name }), null);
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['cloud'] });
      toast(t('Entregue ao professor.'));
      onClose();
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  return (
    <Modal open onClose={onClose} title={activity.title} wide footer={<><Button variant="secondary" onClick={onClose}>{t('Cancelar')}</Button><Button disabled={!ready} loading={send.isPending} onClick={() => send.mutate()}>{t('Entregar')}</Button></>}>
      {activity.description && <p className="mb-2 whitespace-pre-wrap text-sm text-ink-300">{activity.description}</p>}
      <Textarea rows={12} maxLength={6000} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Escreva sua resposta aqui ou anexe um arquivo.')} />
      <label className="mt-3 flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-ink-600 px-4 py-3 text-[15px] focus-within:border-brand-500 hover:border-brand-500">
        <Paperclip className="size-5 shrink-0 text-brand-400" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{file ? file.name : t('Anexar arquivo')}</span>
          <span className={cx('block text-xs', problem ? 'text-danger-400' : 'text-ink-400')}>{problem ?? t('PDF, Word ou foto, até 10 MB.')}</span>
        </span>
        <input type="file" className="sr-only" accept={WORK_FILE_ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <p className="mt-2 text-xs text-ink-400">{t('Só o professor lê. Você pode reenviar até ele dar a nota.')}</p>
    </Modal>
  );
}
