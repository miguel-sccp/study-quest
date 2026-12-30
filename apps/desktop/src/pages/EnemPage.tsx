import { useEffect, useRef, useState } from 'react';
import { ToolsDock } from '../ui/ToolsDock';
import { useLocation } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, CheckCircle2, ClipboardList, Crown, Flag, Lock, XCircle } from 'lucide-react';
import { ENEM_AREAS, type EnemArea } from '@sq/core';
import { useApp } from '../lib/app';
import { aiErrorText, aiSupported, useAi } from '../lib/ai';
import { completeEnemMock, createEnemMock, enemScore, missingInMock, FREE_PER_WEEK, saveEnemMock, useEnemMocks, useRefreshEnem, useWeeklyGate, type EnemMockRecord } from '../lib/enem';
import { openPremiumSite } from '../lib/premium';
import { blockedToolExams, classExamLimits, examTimeLeft, submitClassExam, withGrading } from '../lib/teacher';
import { createRealMock, FULL_PER_AREA, realCount, realMockSize, sourceLabel } from '../lib/realExams';
import { InlineMd, Markdown } from '../ui/Markdown';
import { NoCopy } from '../ui/NoCopy';
import { ReportQuestionButton } from '../ui/ReportQuestion';
import { useSecureScreen } from '../lib/secureScreen';
import type { ReportTarget } from '../lib/questionReport';
import { choiceIndexForKey } from '../ui/questions';
import { Bubble } from '../ui/questions';
import { Badge, Button, Card, Modal, Progress, SectionTitle, Spinner, cx, useToast, dialogOpen } from '../ui/kit';
import { fmtDate, t, tk, tn } from '../lib/i18n';

const PER_AREA = 5;
const LETTERS = 'ABCDE';
const fmt = (iso: string) => fmtDate(iso, { day: 'numeric', month: 'short' });
const mins = (ms: number) => t('{n} min', { n: Math.floor(ms / 60000) });
const label = (a: EnemArea) => t(ENEM_AREAS.find((x) => x.id === a)!.label);
/** Nomes e matérias das áreas (vêm do core em português): marcados aqui para entrar nos dicionários. */
export const AREA_TEXTS = [
  tk('Linguagens'), tk('Ciências Humanas'), tk('Ciências da Natureza'), tk('Matemática'),
  tk('português (interpretação de texto, gramática em uso), literatura, artes e inglês'), tk('história do Brasil e geral, geografia, filosofia e sociologia'),
  tk('biologia, química e física'), tk('matemática e suas tecnologias (razão e proporção, porcentagem, estatística, geometria, funções)'),
];

export function EnemPage() {
  const { repo } = useApp();
  const mocks = useEnemMocks(repo);
  const [current, setCurrent] = useState<EnemMockRecord | null>(null);
  /** Simulado que veio menor e o aluno quis começar assim mesmo. */
  const [startShort, setStartShort] = useState<string | null>(null);
  // Simulado da turma: a tela de Turmas abre direto o simulado pelo id.
  const openId = (useLocation().state as { openMockId?: string } | null)?.openMockId;
  useEffect(() => {
    const m = openId ? mocks.data?.find((x) => x.id === openId) : undefined;
    if (m) setCurrent(m);
  }, [openId, mocks.data]);
  if (mocks.isLoading) return <div className="p-8"><Spinner /></div>;
  if (current && !current.finishedAt && startShort !== current.id && missingInMock(current).length > 0 && current.answers.every((a) => a == null))
    return <EnemShort mock={current} onChange={setCurrent} onStart={() => setStartShort(current.id)} onBack={() => setCurrent(null)} />;
  if (current && !current.finishedAt) return <EnemRunner mock={current} onDone={setCurrent} />;
  if (current?.unsent) return <EnemUnsent mock={current} onSent={setCurrent} onBack={() => setCurrent(null)} />;
  if (current) return <EnemResult mock={current} onBack={() => setCurrent(null)} />;
  return <EnemHome mocks={mocks.data ?? []} onOpen={setCurrent} />;
}

function EnemHome({ mocks, onOpen }: { mocks: EnemMockRecord[]; onOpen: (m: EnemMockRecord) => void }) {
  const { repo } = useApp();
  const router = useAi();
  const toast = useToast();
  const refresh = useRefreshEnem();
  // Simulado da turma não conta no limite da semana.
  const gate = useWeeklyGate(mocks.filter((m) => m.kind !== 'turma').map((m) => m.createdAt));
  const [areas, setAreas] = useState<EnemArea[]>(ENEM_AREAS.map((a) => a.id));
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<'ia' | 'real'>('ia');
  const realAreas = areas.filter((a) => realCount([a]) > 0);
  const realAvailable = realCount(realAreas);
  const fullSize = realMockSize(realAreas, FULL_PER_AREA);
  const createReal = useMutation({
    // Simulado completo (Premium): todas as questões reais das áreas, até 45 por área, como no ENEM.
    mutationFn: (full: boolean) => (full ? createRealMock(repo, realAreas, FULL_PER_AREA, t('Simulado completo')) : createRealMock(repo, realAreas, PER_AREA)),
    onSuccess: async (m) => { await refresh(); onOpen(m); },
    onError: (e) => toast(String((e as Error).message), 'danger'),
  });
  const create = useMutation({
    mutationFn: () => createEnemMock(repo, router, areas, PER_AREA, setStep),
    onSuccess: async (m) => { await refresh(); onOpen(m); },
    onError: (e) => toast(aiErrorText(e), 'danger'),
  });
  const toggle = (a: EnemArea) => setAreas((xs) => (xs.includes(a) ? xs.filter((x) => x !== a) : [...xs, a]));

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-6 sm:px-8 sm:py-8">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{t('Simulado ENEM')}</h1>
          {mode === 'ia' && (gate.premium ? <Badge tone="brand">{t('Premium: ilimitado')}</Badge> : <Badge>{gate.used >= FREE_PER_WEEK ? t('Grátis: {n} simulado por semana · já usado', { n: FREE_PER_WEEK }) : t('Grátis: {n} simulado por semana · disponível', { n: FREE_PER_WEEK })}</Badge>)}
        </div>
        <p className="mt-2 max-w-2xl text-[16px] leading-relaxed text-ink-400">{t('Questões que já caíram em prova, com gabarito oficial, ou inéditas no mesmo estilo.')}</p>
      </header>
      <Card className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t('Tipo de questão')}>
          {([['real', t('Provas reais'), t('Enem, ITA e vestibulares, com prova, ano e número da questão. Gabarito oficial.')], ['ia', t('Questões inéditas'), t('Questões inéditas no estilo do ENEM, até {n} por área, feitas por IA e com correção comentada.', { n: PER_AREA })]] as const).map(([id, title, desc]) => (
            <button key={id} type="button" role="radio" aria-checked={mode === id} onClick={() => setMode(id)}
              className={cx('rounded-xl border px-4 py-3 text-left', mode === id ? 'border-brand-500 bg-brand-500/8' : 'border-ink-700 hover:border-ink-600')}>
              <span className="block font-medium">{title}</span><span className="block text-xs text-ink-400">{desc}</span>
            </button>
          ))}
        </div>
        <div className="text-sm font-medium">{t('Áreas do simulado')}</div>
        <div className="grid gap-2 sm:grid-cols-2">
          {ENEM_AREAS.map((a) => {
            // Área sem questão real no banco ainda: aparece, mas não dá para marcar (só no modo prova real).
            const empty = mode === 'real' && realCount([a.id]) === 0;
            const on = areas.includes(a.id) && !empty;
            return (
              <label key={a.id} className={cx('flex items-start gap-3 rounded-xl border px-4 py-3', empty ? 'border-ink-700 opacity-60' : 'cursor-pointer', on ? 'border-brand-500 bg-brand-500/8' : 'border-ink-700')}>
                <input type="checkbox" className="mt-1" disabled={empty} checked={on} onChange={() => toggle(a.id)} />
                <span><span className="block font-medium">{t(a.label)}</span><span className="block text-xs text-ink-400">{empty ? t('Ainda sem questões de provas reais. Entram numa próxima atualização.') : t(a.subjects)}</span></span>
              </label>
            );
          })}
        </div>
        {mode === 'real' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <Button loading={createReal.isPending && !createReal.variables} disabled={!areas.length || realAvailable === 0 || createReal.isPending} onClick={() => createReal.mutate(false)}>
                <ClipboardList className="size-4" /> {t('Começar simulado · {n} questões', { n: realMockSize(areas, PER_AREA) })}
              </Button>
              {gate.premium ? (
                <Button variant="secondary" loading={createReal.isPending && !!createReal.variables} disabled={!areas.length || realAvailable === 0 || createReal.isPending} onClick={() => createReal.mutate(true)}>
                  <ClipboardList className="size-4" /> {t('Simulado completo · {n} questões', { n: fullSize })}
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => void openPremiumSite()} title={t('Recurso do Premium')}>
                  <Lock className="size-4" /> {t('Simulado completo (Premium)')}
                </Button>
              )}
            </div>
            <p className="text-xs text-ink-400">
              {gate.premium
                ? t('O completo usa todas as questões reais das áreas escolhidas, até {n} por área, como no ENEM.', { n: FULL_PER_AREA })
                : <>{t('O simulado completo, com todas as questões reais (até {n} por área, como no ENEM), é do Premium.', { n: FULL_PER_AREA })} <button type="button" className="inline-flex items-center gap-1 font-semibold text-brand-400 hover:underline" onClick={() => void openPremiumSite()}><Crown className="size-3.5" /> {t('Torne-se Premium')}</button></>}
            </p>
            {realAvailable === 0 && <span className="text-sm text-ink-400">{t('As questões das provas oficiais ainda estão sendo conferidas e entram numa próxima atualização.')}</span>}
          </div>
        ) : (
        <div className="flex flex-wrap items-center gap-3">
          {gate.allowed ? (
            <Button loading={create.isPending} disabled={!aiSupported || !areas.length} onClick={() => create.mutate()}>
              <ClipboardList className="size-4" /> {t('Gerar simulado · {n} questões', { n: areas.length * PER_AREA })}
            </Button>
          ) : (
            <Button onClick={() => void openPremiumSite()}><Crown className="size-4" /> {t('Torne-se Premium para fazer mais')}</Button>
          )}
          {!gate.allowed && <span className="inline-flex items-center gap-1 text-sm text-ink-400"><Lock className="size-3.5" /> {t('Você já fez o simulado grátis desta semana.')}</span>}
          {create.isPending && step >= areas.length && <span className="text-sm text-ink-400">{t('Conferindo os gabaritos…')}</span>}
          {create.isPending && step < areas.length && <span className="text-sm text-ink-400">{t('Criando {area} ({atual} de {total})…', { area: label(areas[Math.min(step, areas.length - 1)]!), atual: Math.min(step + 1, areas.length), total: areas.length })}</span>}
          {!aiSupported && <span className="text-sm text-ink-400">{t('O simulado usa a IA, disponível no app instalado.')}</span>}
        </div>
        )}
      </Card>
      {mocks.length > 0 && (
        <section>
          <SectionTitle>{t('Seus simulados')}</SectionTitle>
          <div className="border-t border-ink-700">
            {mocks.map((m) => {
              const ok = enemScore(m).right;
              return (
                <button key={m.id} onClick={() => onOpen(m)} className="flex w-full items-center gap-4 border-b border-ink-700 px-1 py-3.5 text-left hover:bg-ink-850">
                  <span className="w-20 shrink-0 font-bold tabular-nums">{m.unsent ? t('Enviar') : m.finishedAt ? `${ok}/${m.questions.length}` : t('Continuar')}</span>
                  <span className="min-w-0 flex-1 truncate text-sm">{m.kind === 'turma' ? t('Turma · {titulo}', { titulo: m.title ?? t('Simulado') }) : m.kind === 'real' ? (m.title ? t('Provas reais ({titulo}) · {areas}', { titulo: m.title.toLowerCase(), areas: m.areas.map(label).join(', ') }) : t('Provas reais · {areas}', { areas: m.areas.map(label).join(', ') })) : m.areas.map(label).join(', ')}</span>
                  <span className="shrink-0 text-xs text-ink-400">{fmt(m.createdAt)}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

/** Vieram menos questões que o pedido: avisa antes de começar e deixa completar. */
function EnemShort({ mock, onChange, onStart, onBack }: { mock: EnemMockRecord; onChange: (m: EnemMockRecord) => void; onStart: () => void; onBack: () => void }) {
  const { repo } = useApp();
  const router = useAi();
  const toast = useToast();
  const refresh = useRefreshEnem();
  const missing = missingInMock(mock);
  const have = mock.questions.length;
  const complete = useMutation({
    mutationFn: () => completeEnemMock(repo, router, mock, () => {}),
    onSuccess: async (m) => {
      await refresh();
      if (m.questions.length === have) toast(t('Nenhuma questão nova passou na conferência. Você pode tentar de novo ou começar assim.'), 'danger');
      onChange(m);
    },
    onError: (e) => toast(aiErrorText(e), 'danger'),
  });
  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      <Button variant="secondary" size="sm" disabled={complete.isPending} onClick={onBack}><ArrowLeft className="size-4" /> {t('Simulados')}</Button>
      <Card className="space-y-4">
        <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{t('O simulado veio com {n} de {total} questões', { n: have, total: mock.areas.length * mock.perArea! })}</h1>
        <p className="text-sm text-ink-300">{t('As que não passaram na conferência do gabarito ficaram de fora.')}</p>
        <ul className="space-y-1 text-sm">
          {missing.map(({ area, missing: n }) => (
            <li key={area} className="flex justify-between gap-3"><span>{label(area)}</span><span className="tabular-nums text-ink-400">{tn(n, 'falta {n} questão', 'faltam {n} questões')}</span></li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-3">
          <Button loading={complete.isPending} disabled={!aiSupported} onClick={() => complete.mutate()}><ClipboardList className="size-4" /> {t('Criar as que faltam')}</Button>
          <Button variant="secondary" disabled={complete.isPending} onClick={onStart}>{tn(have, 'Começar com {n} questão', 'Começar com {n} questões')}</Button>
        </div>
        <p className="text-xs text-ink-400">{t('Criar as que faltam usa mais pedidos de IA do dia, mas não conta como outro simulado da semana.')}</p>
      </Card>
    </div>
  );
}

/** Entrega o simulado da turma. Sem conseguir, ele fica guardado como "não enviado" e o aluno tenta de novo depois. */
function useDeliver() {
  const { repo } = useApp();
  const toast = useToast();
  const refresh = useRefreshEnem();
  const qc = useQueryClient();
  return async (m: EnemMockRecord): Promise<EnemMockRecord> => {
    let out: EnemMockRecord = { ...m, unsent: true };
    // Guarda antes de enviar: se o app fechar no meio, as respostas não se perdem.
    await saveEnemMock(repo, out);
    try {
      const g = await submitClassExam(m.classExamId!, m.answers);
      out = withGrading(m, g);
      await saveEnemMock(repo, out);
      toast(enemScore(out).right === g.correct ? t('Nota enviada para o professor.') : t('Você já tinha entregado essa prova. Vale a primeira nota: {certas} de {total}.', { certas: g.correct, total: g.total }));
    } catch (e) {
      toast(t('A prova não foi enviada: {erro} Suas respostas estão guardadas.', { erro: (e as Error).message }), 'danger');
    }
    await Promise.all([refresh(), qc.invalidateQueries({ queryKey: ['cloud', 'class-exams'] })]);
    return out;
  };
}

/** Prova da turma terminada sem internet (ou com erro no servidor): só aparece a nota depois de enviar. */
function EnemUnsent({ mock, onSent, onBack }: { mock: EnemMockRecord; onSent: (m: EnemMockRecord) => void; onBack: () => void }) {
  const deliver = useDeliver();
  const send = useMutation({ mutationFn: () => deliver(mock), onSuccess: onSent });
  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      <Button variant="secondary" size="sm" disabled={send.isPending} onClick={onBack}><ArrowLeft className="size-4" /> {t('Simulados')}</Button>
      <Card className="space-y-4">
        <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{t('Falta enviar a prova')}</h1>
        <p className="text-sm text-ink-300">{t('Suas respostas estão guardadas neste aparelho. Com internet, envie para o professor receber a nota e você ver a correção.')}</p>
        <Button loading={send.isPending} onClick={() => send.mutate()}>{t('Enviar agora')}</Button>
      </Card>
    </div>
  );
}

function EnemRunner({ mock, onDone }: { mock: EnemMockRecord; onDone: (m: EnemMockRecord) => void }) {
  const { repo } = useApp();
  const toast = useToast();
  const refresh = useRefreshEnem();
  const deliver = useDeliver();
  const [answers, setAnswers] = useState(mock.answers);
  // Questão criada pela IA que foi reportada e refeita entra no lugar. Oficiais e do professor não mudam.
  const [questions, setQuestions] = useState(mock.questions);
  const [i, setI] = useState(Math.max(0, answers.findIndex((a) => a == null)));
  const started = useRef(Date.now());
  const [confirm, setConfirm] = useState(false);
  const q = questions[i]!;
  const blanks = answers.filter((a) => a == null).length;
  const answered = answers.filter((a) => a != null).length;
  // Simulado passado pelo professor: no Android, sem print nem gravação de tela.
  useSecureScreen(mock.kind === 'turma');
  const official = mock.kind === 'real' || mock.kind === 'turma' || !!q.source;
  // Ferramentas liberadas, menos no simulado da turma em que o professor desligou (até saber, ficam escondidas).
  const toolsBlocked = useQuery({ queryKey: ['cloud', 'exam-tools'], queryFn: blockedToolExams, enabled: !!mock.classExamId });
  const blocked = !!mock.classExamId && (toolsBlocked.isLoading || !!toolsBlocked.data?.has(mock.classExamId));

  // Tempo limite que o professor pôs: conta desde a primeira vez que o aluno abriu, e entrega sozinho no fim.
  const [startedAt, setStartedAt] = useState(mock.startedAt);
  const limits = useQuery({ queryKey: ['cloud', 'exam-limits'], queryFn: classExamLimits, enabled: !!mock.classExamId });
  const limit = mock.classExamId ? limits.data?.get(mock.classExamId) : undefined;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!limit) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [limit]);
  const left = limit && startedAt ? examTimeLeft(startedAt, limit, now) : null;
  const ended = useRef(false);
  useEffect(() => {
    if (left !== 0 || ended.current) return;
    toast(t('O tempo acabou. Suas respostas foram entregues.'));
    void finish();
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps

  // Guarda as respostas a cada mudança (dá para fechar e continuar depois).
  useEffect(() => { void saveEnemMock(repo, { ...mock, startedAt, questions, answers }); }, [answers, questions]); // eslint-disable-line react-hooks/exhaustive-deps

  async function replaceQuestion(r: ReportTarget) {
    if (r.kind !== 'enem') return;
    const k = i;
    const nextQ = questions.map((x, j) => (j === k ? r.q : x));
    const nextA = answers.map((x, j) => (j === k ? null : x));
    await saveEnemMock(repo, { ...mock, startedAt, questions: nextQ, answers: nextA });
    setQuestions(nextQ);
    setAnswers(nextA);
  }
  useEffect(() => { document.querySelector('main')?.scrollTo({ top: 0 }); }, [i]);
  // Teclado: A a E (ou 1 a 5) marcam a opção, setas mudam de questão, Enter vai para a próxima.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || dialogOpen()) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest?.('input,textarea,select')) return;
      const k = choiceIndexForKey(e.key, q.options.length);
      if (k >= 0) setAnswers((a) => a.map((x, j) => (j === i ? k : x)));
      else if (e.key === 'ArrowRight' && i < questions.length - 1) setI(i + 1);
      else if (e.key === 'ArrowLeft' && i > 0) setI(i - 1);
      else if (e.key === 'Enter' && !e.repeat && !el?.closest?.('a,button:not([role=radio])')) {
        e.preventDefault();
        if (i < questions.length - 1) setI(i + 1);
        else setConfirm(true);
      }
    };
    addEventListener('keydown', h);
    return () => removeEventListener('keydown', h);
  }, [i, q, questions.length]);

  async function finish() {
    if (ended.current) return;
    ended.current = true;
    const done = { ...mock, startedAt, questions, answers, finishedAt: new Date().toISOString(), timeMs: mock.timeMs + (Date.now() - started.current) };
    if (done.classExamId) return onDone(await deliver(done));
    await saveEnemMock(repo, done);
    await refresh();
    onDone(done);
  }

  if (mock.classExamId && limits.isLoading) return <div className="p-8"><Spinner /></div>;
  // Com tempo limite, o aluno sabe antes: o relógio só começa quando ele toca em Começar.
  if (limit && !startedAt)
    return (
      <div className="mx-auto max-w-xl px-4 py-10 sm:px-8 sm:py-16">
        <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{mock.title ?? t('Simulado')}</h1>
        <p className="mt-3 text-[17px] leading-relaxed text-ink-300">{tn(questions.length, '{n} questão', '{n} questões')}, {t('{n} min', { n: limit })}. {t('O relógio não para se você fechar o app. No fim do tempo, suas respostas são entregues.')}</p>
        <Button size="lg" className="mt-6" onClick={() => { setNow(Date.now()); started.current = Date.now(); setStartedAt(new Date().toISOString()); }}>{t('Começar')}</Button>
      </div>
    );

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 pb-32 sm:px-6">
      <div className="mb-4 flex items-center justify-between gap-3 text-sm text-ink-400">
        <span>{label(q.area)} · {q.source ? sourceLabel(q.source) : q.topic}</span>
        <span className="flex shrink-0 items-center gap-1 whitespace-nowrap">
          <ToolsDock titles={[label(q.area), q.topic]} bodies={[q.text]} lessonTitle={q.topic} blocked={blocked} />
          {left !== null && <span role="timer" className={cx('mr-2 font-titulo text-[17px] font-bold tabular-nums', left < 5 * 60_000 ? 'text-danger-400' : 'text-ink-100')}>{fmtLeft(left)}</span>}
          <span className="tabular-nums">{t('{atual} de {total}', { atual: i + 1, total: questions.length })}</span>
        </span>
      </div>
      <Progress value={answered / questions.length} className="mb-6" />
      <NoCopy>
      <Markdown className="text-[18px] leading-relaxed">{q.text}</Markdown>
      <div className="mt-6" role="radiogroup" aria-label={t('Alternativas')}>
        {q.options.map((o, k) => (
          <button key={k} type="button" role="radio" aria-checked={answers[i] === k} data-marcada={answers[i] === k} onClick={() => setAnswers((a) => a.map((x, j) => (j === i ? k : x)))} className="sq-op">
            <Bubble>{LETTERS[k]}</Bubble>
            <InlineMd className={cx('min-w-0 flex-1 text-[17px]', answers[i] === k && 'font-semibold')}>{o}</InlineMd>
          </button>
        ))}
      </div>
      </NoCopy>
      <div className="mt-4 flex justify-end">
        <ReportQuestionButton key={i} target={{ kind: 'enem', q, replaceable: !official }} source={mock.kind === 'turma' ? 'turma' : official ? 'enem_real' : 'enem'} onReplaced={official ? undefined : replaceQuestion} />
      </div>
      {/* No computador a barra começa depois do menu lateral (15rem), sem cobrir o fim dele. */}
      <div className="fixed inset-x-0 bottom-[calc(60px+env(safe-area-inset-bottom))] border-t md:left-60 border-ink-700 bg-ink-900/90 px-4 py-3 backdrop-blur-xl md:bottom-0 md:py-4">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <Button variant="secondary" disabled={i === 0} onClick={() => setI(i - 1)}><ArrowLeft className="size-4" /> {t('Anterior')}</Button>
          <span className="hidden text-sm text-ink-400 sm:block">{tn(answered, '{n} respondida', '{n} respondidas')}</span>
          {i < questions.length - 1 ? (
            <Button onClick={() => setI(i + 1)}>{t('Próxima')} <ArrowRight className="size-4" /></Button>
          ) : (
            <Button onClick={() => setConfirm(true)}><Flag className="size-4" /> {t('Finalizar')}</Button>
          )}
        </div>
      </div>
      <Modal open={confirm} onClose={() => setConfirm(false)} title={t('Finalizar o simulado?')} footer={<><Button variant="ghost" onClick={() => { setConfirm(false); if (blanks) setI(answers.findIndex((a) => a == null)); }}>{blanks ? t('Ir para a que falta') : t('Voltar')}</Button><Button onClick={() => { setConfirm(false); void finish(); }}>{t('Finalizar')}</Button></>}>
        <p className="text-sm text-ink-300">{blanks ? tn(blanks, 'Falta {n} questão em branco, e ela conta como errada.', 'Faltam {n} questões em branco, e elas contam como erradas.') : t('Você respondeu todas. Depois de finalizar não dá para mudar as respostas.')}</p>
      </Modal>
    </div>
  );
}

const fmtLeft = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${two(Math.floor(s / 60))}:${two(s % 60)}`;
};

function EnemResult({ mock, onBack }: { mock: EnemMockRecord; onBack: () => void }) {
  const ok = mock.questions.map((q, i) => mock.answers[i] === q.correct);
  const total = ok.filter(Boolean).length;
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      <Button variant="secondary" size="sm" onClick={onBack}><ArrowLeft className="size-4" /> {t('Simulados')}</Button>
      <Card>
        <div className="text-sm text-ink-400">{fmt(mock.createdAt)} · {mins(mock.timeMs)}</div>
        <div className="mt-1 font-titulo text-[64px] font-extrabold leading-none tabular-nums tracking-[-0.03em]">{total}<span className="text-xl font-medium text-ink-400"> {t('de {total} acertos', { total: mock.questions.length })}</span></div>
        <div className="mt-5 space-y-3">
          {mock.areas.map((a) => {
            const idx = mock.questions.map((q, i) => (q.area === a ? i : -1)).filter((i) => i >= 0);
            const c = idx.filter((i) => ok[i]).length;
            return (
              <div key={a}>
                <div className="flex justify-between text-sm"><span>{label(a)}</span><span className="tabular-nums text-ink-300">{idx.length ? t('{atual} de {total}', { atual: c, total: idx.length }) : t('sem questões')}</span></div>
                <Progress value={idx.length ? c / idx.length : 0} className="mt-1" color={c / Math.max(1, idx.length) < 0.6 ? 'danger' : 'brand'} />
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-xs text-ink-400">{mock.kind === 'real' ? t('Questões de provas reais, corrigidas pelo gabarito oficial.') : t('Questões criadas pela IA no estilo do ENEM.')} {t('A nota oficial do ENEM usa outro cálculo (TRI), então conte os acertos como treino.')}</p>
      </Card>
      <SectionTitle>{t('Correção')}</SectionTitle>
      <div className="space-y-4">
        {mock.questions.map((q, i) => (
          <Card key={i} className="space-y-3">
            <div className="flex items-center gap-2 text-sm">
              {ok[i] ? <CheckCircle2 className="size-4 text-brand-500" /> : <XCircle className="size-4 text-danger-400" />}
              <span className="font-semibold">{t('Questão {n}', { n: i + 1 })}</span><span className="text-ink-400">· {label(q.area)} · {q.source ? sourceLabel(q.source) : q.topic}</span>
            </div>
            <Markdown className="text-[15px]">{q.text}</Markdown>
            <div className="text-sm">
              <div>{q.source ? t('Resposta certa (gabarito oficial):') : t('Resposta certa:')} <b>{LETTERS[q.correct]}</b>) <InlineMd className="inline [&_p]:inline" inherit>{q.options[q.correct]!}</InlineMd></div>
              {!ok[i] && <div className="text-ink-400"><InlineMd inherit>{t('Sua resposta: {resposta}', { resposta: mock.answers[i] == null ? t('em branco') : `${LETTERS[mock.answers[i]!]}) ${q.options[mock.answers[i]!]}` })}</InlineMd></div>}
            </div>
            {q.explanation && <Markdown className="rounded-xl bg-ink-850 px-4 py-3 text-sm">{q.explanation}</Markdown>}
          </Card>
        ))}
      </div>
    </div>
  );
}
