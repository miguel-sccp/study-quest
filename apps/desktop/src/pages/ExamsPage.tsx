import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, CalendarCheck, ClipboardCheck, ClipboardList, Pencil, Plus, Timer, Trash2 } from 'lucide-react';
import { diffDays, ENEM_AREAS, localDayKey, newId, nowIso, reliableQuestions, type Question } from '@sq/core';
import type { Exam, MockExamRecord } from '@sq/core';
import { useApp } from '../lib/app';
import { studyLink } from '../lib/studyLink';
import { enemScore, useEnemMocks, type EnemMockRecord } from '../lib/enem';
import { useSubjects, useTracks } from '../lib/queries';
import { Badge, Button, Card, Empty, Field, Input, Modal, Select, SectionTitle, Spinner, Textarea, cx, useToast } from '../ui/kit';
import { fmtDate } from './PlanPage';
import { fmtDate as fmtDay, t } from '../lib/i18n';

export interface MockConfig {
  trackIds: string[];
  unitIds: string[];
  count: number;
  difficulty: 'any' | 'easy' | 'medium' | 'hard';
  timeLimitMin: number | null;
  targetPct: number;
  examId?: string | null;
  planId?: string | null;
  planItem?: string | null;
}

export interface MockResult {
  score: number;
  correct: number;
  total: number;
  timeMs: number;
  perQuestion: { questionId: string; correct: boolean; score: number }[];
}

export function ExamsPage() {
  const { repo } = useApp();
  const [params, setParams] = useSearchParams();
  const exams = useQuery({ queryKey: ['exams'], queryFn: () => repo.listExams() });
  const mocks = useQuery({ queryKey: ['mocks'], queryFn: () => repo.listMockExams() });
  // Os simulados do ENEM ficam em outra tela, mas o histórico é um só.
  const enem = useEnemMocks(repo);
  const [editExam, setEditExam] = useState<Exam | 'new' | null>(null);
  const [newMock, setNewMock] = useState(false);
  const [studyFor, setStudyFor] = useState<Exam | null>(null);
  useEffect(() => {
    if (params.get('novo')) setNewMock(true);
  }, [params]);
  const today = localDayKey(new Date());
  if (exams.isLoading || mocks.isLoading) return <div className="p-8"><Spinner /></div>;
  const upcoming = (exams.data ?? []).filter((e) => e.date >= today);
  const history = [...(mocks.data ?? []).map((m) => ({ at: m.createdAt, m })), ...(enem.data ?? []).map((x) => ({ at: x.createdAt, enem: x }))].sort((a, b) => b.at.localeCompare(a.at));
  const pastExams = (exams.data ?? []).filter((e) => e.date < today);

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-8 sm:py-8">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{t('Provas e simulados')}</h1>
          <p className="mt-2 max-w-2xl text-[16px] leading-relaxed text-ink-400">{t('Marque o dia da prova e treine antes com um simulado.')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/enem" className="inline-flex h-10 items-center gap-2 rounded-xl bg-ink-800 px-4 text-sm font-semibold hover:bg-ink-700"><ClipboardCheck className="size-4" /> {t('Simulado ENEM')}</Link>
          <Button variant="secondary" onClick={() => setEditExam('new')}><CalendarCheck className="size-4" /> {t('Nova prova')}</Button>
          <Button onClick={() => setNewMock(true)}><ClipboardList className="size-4" /> {t('Novo simulado')}</Button>
        </div>
      </header>

      {/* grid-cols-1: sem ele, no celular um nome comprido alargava a coluna e tudo saía cortado na direita. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="min-w-0">
          <SectionTitle>{t('Próximas provas')}</SectionTitle>
          {upcoming.length === 0 ? <Empty title={t('Nenhuma prova cadastrada')}>{t('Cadastre a data e o conteúdo para organizar seu cronograma.')}</Empty> : (
            <div className="space-y-3">
              {upcoming.map((e) => <ExamCard key={e.id} e={e} onEdit={() => setEditExam(e)} />)}
            </div>
          )}
          {pastExams.length > 0 && (
            <details className="mt-4 text-sm text-ink-400">
              <summary className="cursor-pointer">{t('Provas passadas ({n})', { n: pastExams.length })}</summary>
              <div className="mt-2 space-y-2">{pastExams.map((e) => <ExamCard key={e.id} e={e} onEdit={() => setEditExam(e)} />)}</div>
            </details>
          )}
        </div>
        <div className="min-w-0">
          <SectionTitle>{t('Histórico de simulados')}</SectionTitle>
          {history.length === 0 ? <Empty title={t('Nenhum simulado ainda')}>{t('Crie um simulado escolhendo conteúdos, quantidade de questões e tempo.')}</Empty> : (
            <div className="space-y-2">
              {history.map((h) => ('m' in h ? <MockRow key={h.m.id} m={h.m} /> : <EnemRow key={h.enem.id} m={h.enem} />))}
            </div>
          )}
        </div>
      </div>

      <ExamModal value={editExam} onClose={() => setEditExam(null)} onCreated={setStudyFor} />
      <StudyForExamModal exam={studyFor} onClose={() => setStudyFor(null)} />
      <MockModal open={newMock} onClose={() => { setNewMock(false); if (params.get('novo')) setParams({}); }} presetTrack={params.get('track')} planId={params.get('plan')} planItem={params.get('item')} />
    </div>
  );
}

function ExamCard({ e, onEdit }: { e: Exam; onEdit: () => void }) {
  const days = diffDays(localDayKey(new Date()), e.date);
  return (
    <Card className="flex items-center gap-4 p-4">
      <div className={cx('grid size-12 shrink-0 place-items-center rounded-xl text-center leading-none', days < 0 ? 'bg-ink-700 text-ink-400' : days <= 3 ? 'bg-danger-500/15 text-danger-400' : 'bg-brand-500/10 text-brand-300')}>
        <span className="text-lg font-bold">{Math.abs(days)}</span>
        <span className="text-[9px] uppercase">{days < 0 ? t('atrás') : days === 1 ? t('dia') : t('dias')}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold">{e.name}</div>
        <div className="text-xs text-ink-400">{fmtDate(e.date)}{e.time ? ' ' + t('às {hora}', { hora: e.time }) : ''}{e.targetPct ? ' · ' + t('meta {meta}%', { meta: e.targetPct }) : ''}{e.estQuestions ? ' · ' + t('~{n} questões', { n: e.estQuestions }) : ''}</div>
        {e.notes && <div className="mt-1 truncate text-xs text-ink-500">{e.notes}</div>}
      </div>
      <button aria-label={t('Editar prova')} onClick={onEdit} className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-700"><Pencil className="size-4" /></button>
    </Card>
  );
}

function MockRow({ m }: { m: MockExamRecord }) {
  const r = m.result as MockResult | null;
  const cfg = m.config as MockConfig;
  return (
    <Link to={`/simulado/${m.id}`} className="block">
      <Card className="flex items-center gap-3 p-4 hover:border-ink-500">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{m.name}</div>
          <div className="text-xs text-ink-400">{fmtDay(m.createdAt)} · {t('{n} questões', { n: m.questionIds.length })}{cfg.timeLimitMin ? ' · ' + t('{n} min', { n: cfg.timeLimitMin }) : ''}</div>
        </div>
        {r ? <Badge tone={r.score * 100 >= cfg.targetPct ? 'brand' : 'danger'}>{t('{pct}% (meta {meta}%)', { pct: Math.round(r.score * 100), meta: cfg.targetPct })}</Badge> : <Badge tone="info">{t('não concluído')}</Badge>}
      </Card>
    </Link>
  );
}

/** Simulado ENEM no mesmo histórico: abre a correção (ou continua) na tela do ENEM. */
function EnemRow({ m }: { m: EnemMockRecord }) {
  const s = enemScore(m);
  return (
    <Link to="/enem" state={{ openMockId: m.id }} className="block">
      <Card className="flex items-center gap-3 p-4 hover:border-ink-500">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{t('Simulado ENEM')}{m.title ? ` · ${m.title}` : ''}</div>
          <div className="truncate text-xs text-ink-400">{fmtDay(m.createdAt)} · {t('{n} questões', { n: m.questions.length })} · {m.areas.map((a) => t(ENEM_AREAS.find((x) => x.id === a)!.label)).join(', ')}</div>
        </div>
        {m.unsent ? <Badge tone="danger">{t('não enviado')}</Badge> : m.finishedAt ? <Badge tone={s.pct >= 60 ? 'brand' : 'danger'}>{t('{certas} de {total}', { certas: s.right, total: s.total })}</Badge> : <Badge tone="info">{t('não concluído')}</Badge>}
      </Card>
    </Link>
  );
}

function ExamModal({ value, onClose, onCreated }: { value: Exam | 'new' | null; onClose: () => void; onCreated: (e: Exam) => void }) {
  const { repo } = useApp();
  const subjects = useSubjects();
  const tracks = useTracks();
  const qc = useQueryClient();
  const [e, setE] = useState<Exam | null>(null);
  useEffect(() => {
    if (value === 'new')
      setE({ id: newId('exm_'), name: '', subjectId: null, date: localDayKey(new Date(Date.now() + 7 * 86_400_000)), time: null, unitIds: [], materialIds: [], estQuestions: null, difficulty: null, targetPct: 70, notes: '', createdAt: nowIso() });
    else setE(value);
  }, [value]);
  const units = useQuery({
    queryKey: ['exam-units', e?.subjectId],
    enabled: !!e?.subjectId,
    queryFn: async () => {
      const ts = (tracks.data ?? []).filter((tr) => tr.subjectId === e!.subjectId);
      const out: { id: string; title: string; track: string }[] = [];
      for (const tr of ts) for (const u of (await repo.getTrackTree(tr.id))?.units ?? []) out.push({ id: u.id, title: u.title, track: tr.title });
      return out;
    },
  });
  const save = useMutation({
    mutationFn: async () => {
      if (!e?.name.trim()) throw new Error(t('Informe o nome da prova.'));
      const saved = { ...e, name: e.name.trim() };
      await repo.saveExam(saved);
      return saved;
    },
    onSuccess: (saved) => {
      void qc.invalidateQueries();
      onClose();
      // Prova nova: logo em seguida oferece montar uma trilha para estudar para ela.
      if (value === 'new') onCreated(saved);
    },
  });
  const del = useMutation({ mutationFn: () => repo.deleteExam(e!.id), onSuccess: () => { void qc.invalidateQueries(); onClose(); } });
  if (!e) return null;
  const set = <K extends keyof Exam>(k: K, v: Exam[K]) => setE({ ...e, [k]: v });
  return (
    <Modal open={!!value} onClose={onClose} wide title={value === 'new' ? t('Nova prova') : t('Editar prova')} footer={
      <>
        {value !== 'new' && <Button variant="danger" className="mr-auto" onClick={() => del.mutate()}><Trash2 className="size-4" /> {t('Excluir')}</Button>}
        <Button variant="ghost" onClick={onClose}>{t('Cancelar')}</Button>
        <Button loading={save.isPending} onClick={() => save.mutate()}>{t('Salvar')}</Button>
      </>
    }>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Nome')} className="sm:col-span-2"><Input autoFocus value={e.name} onChange={(x) => set('name', x.target.value)} placeholder={t('Ex.: Prova bimestral de Biologia')} /></Field>
        <Field label={t('Disciplina')}>
          <Select value={e.subjectId ?? ''} onChange={(x) => setE({ ...e, subjectId: x.target.value || null, unitIds: [] })}>
            <option value="">—</option>
            {(subjects.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('Data')}><Input type="date" value={e.date} onChange={(x) => x.target.value && set('date', x.target.value)} /></Field>
          <Field label={t('Horário (opcional)')}><Input type="time" value={e.time ?? ''} onChange={(x) => set('time', x.target.value || null)} /></Field>
        </div>
        {e.subjectId && (
          <Field group label={t('Conteúdos cobrados')} className="sm:col-span-2">
            <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-ink-600 p-2">
              {(units.data ?? []).map((u) => (
                <label key={u.id} className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-ink-800">
                  <input type="checkbox" checked={e.unitIds.includes(u.id)} onChange={() => set('unitIds', e.unitIds.includes(u.id) ? e.unitIds.filter((x) => x !== u.id) : [...e.unitIds, u.id])} />
                  {u.title} <span className="text-xs text-ink-500">({u.track})</span>
                </label>
              ))}
              {units.data?.length === 0 && <p className="px-2 text-sm text-ink-400">{t('Nenhuma trilha nesta disciplina.')}</p>}
            </div>
          </Field>
        )}
        <Field label={t('Quantidade estimada de questões')}><Input type="number" min={1} value={e.estQuestions ?? ''} onChange={(x) => set('estQuestions', x.target.value ? Number(x.target.value) : null)} /></Field>
        <Field label={t('Dificuldade esperada')}>
          <Select value={e.difficulty ?? ''} onChange={(x) => set('difficulty', x.target.value ? Number(x.target.value) : null)}>
            <option value="">—</option><option value="2">{t('Fácil')}</option><option value="3">{t('Média')}</option><option value="4">{t('Difícil')}</option>
          </Select>
        </Field>
        <Field label={t('Meta de acertos (%)')}><Input type="number" min={1} max={100} value={e.targetPct ?? ''} onChange={(x) => set('targetPct', x.target.value ? Number(x.target.value) : null)} /></Field>
        <Field label={t('Observações')} className="sm:col-span-2"><Textarea rows={2} value={e.notes} onChange={(x) => set('notes', x.target.value)} placeholder={t('Ex.: pode usar calculadora; cai o capítulo 3 inteiro')} /></Field>
      </div>
      {save.error && <p className="mt-3 text-sm text-danger-400">{String((save.error as Error).message)}</p>}
    </Modal>
  );
}

function MockModal({ open, onClose, presetTrack, planId, planItem }: { open: boolean; onClose: () => void; presetTrack: string | null; planId: string | null; planItem: string | null }) {
  const { repo } = useApp();
  const tracks = useTracks();
  const exams = useQuery({ queryKey: ['exams'], queryFn: () => repo.listExams() });
  const nav = useNavigate();
  const toast = useToast();
  const [name, setName] = useState('');
  const [trackIds, setTrackIds] = useState<string[]>([]);
  const [count, setCount] = useState(10);
  const [difficulty, setDifficulty] = useState<MockConfig['difficulty']>('any');
  const [timer, setTimer] = useState<number | null>(null);
  const [target, setTarget] = useState(70);
  const [examId, setExamId] = useState<string>('');
  useEffect(() => {
    if (!open) return;
    if (presetTrack) setTrackIds([presetTrack]);
    else if (tracks.data?.length === 1) setTrackIds([tracks.data[0]!.id]);
  }, [open, presetTrack, tracks.data]);
  const create = useMutation({
    mutationFn: async () => {
      let unitIds: string[] = [];
      const exam = exams.data?.find((x) => x.id === examId);
      if (exam?.unitIds.length) unitIds = exam.unitIds;
      else for (const tid of trackIds) unitIds.push(...((await repo.getTrackTree(tid))?.units.map((u) => u.id) ?? []));
      if (!unitIds.length) throw new Error(t('Escolha ao menos uma trilha.'));
      let pool = reliableQuestions((await repo.getQuestionsForUnits(unitIds)).filter((q) => q.type !== 'essay'));
      if (difficulty !== 'any') {
        const ok = (q: Question) => (difficulty === 'easy' ? q.difficulty <= 2 : difficulty === 'medium' ? q.difficulty === 3 : q.difficulty >= 4);
        const filtered = pool.filter(ok);
        if (filtered.length >= Math.min(count, 5)) pool = filtered;
      }
      if (!pool.length) throw new Error(t('Ainda não há questões desses conteúdos. Estude as lições primeiro.'));
      // Balanced sample across units, one item per variant group.
      const byUnit = new Map<string, Question[]>();
      for (const q of shuffle(pool)) byUnit.set(q.unitId, [...(byUnit.get(q.unitId) ?? []), q]);
      const chosen: Question[] = [];
      const groups = new Set<string>();
      while (chosen.length < Math.min(count, pool.length) && [...byUnit.values()].some((l) => l.length)) {
        for (const list of byUnit.values()) {
          const q = list.shift();
          if (!q || chosen.length >= count) continue;
          if (q.variantGroup && groups.has(q.variantGroup) && list.length) { list.push(q); continue; }
          if (q.variantGroup) groups.add(q.variantGroup);
          chosen.push(q);
        }
      }
      const config: MockConfig = { trackIds, unitIds, count: chosen.length, difficulty, timeLimitMin: timer, targetPct: target, examId: examId || null, planId, planItem };
      const rec: MockExamRecord = { id: newId('mck_'), name: name.trim() || (exam ? t('Simulado: {prova}', { prova: exam.name }) : t('Simulado')), config, questionIds: chosen.map((q) => q.id), answers: {}, result: null, startedAt: null, finishedAt: null, createdAt: nowIso() };
      await repo.saveMockExam(rec);
      if (chosen.length < count) toast(t('Só havia {n} questões disponíveis nesses conteúdos.', { n: chosen.length }), 'info');
      return rec.id;
    },
    onSuccess: (id) => nav(`/simulado/${id}`),
  });
  return (
    <Modal open={open} onClose={onClose} title={t('Novo simulado')} footer={<><Button variant="ghost" onClick={onClose}>{t('Cancelar')}</Button><Button loading={create.isPending} onClick={() => create.mutate()}><Plus className="size-4" /> {t('Criar e começar')}</Button></>}>
      <div className="space-y-4">
        <Field label={t('Nome')}><Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Ex.: Revisão para a prova')} /></Field>
        {(exams.data ?? []).some((e) => e.unitIds.length) && (
          <Field label={t('Basear em uma prova cadastrada (opcional)')}>
            <Select value={examId} onChange={(e) => { setExamId(e.target.value); const ex = exams.data!.find((x) => x.id === e.target.value); if (ex?.targetPct) setTarget(ex.targetPct); if (ex?.estQuestions) setCount(ex.estQuestions); }}>
              <option value="">—</option>
              {exams.data!.filter((e) => e.unitIds.length).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </Select>
          </Field>
        )}
        {!examId && (
          <Field group label={t('Conteúdos (trilhas)')}>
            <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-ink-600 p-2">
              {(tracks.data ?? []).map((tr) => (
                <label key={tr.id} className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-ink-800">
                  <input type="checkbox" checked={trackIds.includes(tr.id)} onChange={() => setTrackIds(trackIds.includes(tr.id) ? trackIds.filter((x) => x !== tr.id) : [...trackIds, tr.id])} /> {tr.title}
                </label>
              ))}
            </div>
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('Quantidade de questões')}><Input type="number" min={1} max={100} value={count} onChange={(e) => setCount(Math.max(1, Math.min(100, Number(e.target.value) || 1)))} /></Field>
          <Field label={t('Dificuldade')}>
            <Select value={difficulty} onChange={(e) => setDifficulty(e.target.value as MockConfig['difficulty'])}>
              <option value="any">{t('Misturada')}</option><option value="easy">{t('Fácil')}</option><option value="medium">{t('Média')}</option><option value="hard">{t('Difícil')}</option>
            </Select>
          </Field>
          <Field label={<span className="flex items-center gap-1"><Timer className="size-3.5" /> {t('Tempo (min, opcional)')}</span>}><Input type="number" min={1} value={timer ?? ''} onChange={(e) => setTimer(e.target.value ? Math.max(1, Number(e.target.value)) : null)} placeholder={t('Sem cronômetro')} /></Field>
          <Field label={t('Meta de acertos (%)')}><Input type="number" min={1} max={100} value={target} onChange={(e) => setTarget(Math.max(1, Math.min(100, Number(e.target.value) || 70)))} /></Field>
        </div>
        {create.error && (
          <div className="space-y-2">
            <p className="text-sm text-danger-400">{String((create.error as Error).message)}</p>
            {/* Sem questões ainda: oferece montar uma trilha para estudar o conteúdo do simulado. */}
            <Button size="sm" variant="secondary" onClick={() => {
              const exam = exams.data?.find((x) => x.id === examId);
              onClose();
              nav(studyLink({ topic: name.trim() || exam?.name || t('Revisão para a prova'), focus: exam?.notes, examId: exam?.id }));
            }}><BookOpen className="size-3.5" /> {t('Montar uma trilha pra estudar')}</Button>
          </div>
        )}
      </div>
    </Modal>
  );
}

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Depois de cadastrar uma prova: "Estudar pra essa prova" monta a trilha com o conteúdo dela e o plano até o dia. */
function StudyForExamModal({ exam, onClose }: { exam: Exam | null; onClose: () => void }) {
  const { repo } = useApp();
  const subjects = useSubjects();
  const nav = useNavigate();
  const units = useQuery({
    queryKey: ['exam-unit-titles', exam?.id],
    enabled: !!exam?.unitIds.length,
    queryFn: async () => (await Promise.all(exam!.unitIds.map((id) => repo.getUnit(id)))).filter(Boolean).map((u) => u!.title),
  });
  if (!exam) return null;
  const subject = subjects.data?.find((s) => s.id === exam.subjectId)?.name ?? null;
  const focus = [units.data?.length ? t('Conteúdos: {lista}.', { lista: units.data.join(', ') }) : '', exam.notes].filter(Boolean).join(' ');
  return (
    <Modal open onClose={onClose} title={t('Prova salva!')} footer={
      <>
        <Button variant="ghost" onClick={onClose}>{t('Agora não')}</Button>
        <Button onClick={() => { onClose(); nav(studyLink({ subject, topic: exam.name, focus, examId: exam.id })); }}><BookOpen className="size-4" /> {t('Estudar pra essa prova')}</Button>
      </>
    }>
      <p className="text-[15px] text-ink-300">{t('Quer uma trilha com o conteúdo de "{prova}" e um plano de estudo até {data}?', { prova: exam.name, data: fmtDate(exam.date) })}</p>
      <p className="mt-2 text-[13px] text-ink-400">{t('Você confere o assunto antes de criar e pode mudar o que quiser.')}</p>
    </Modal>
  );
}
