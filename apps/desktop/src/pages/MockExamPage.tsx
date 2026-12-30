import { useEffect, useRef, useState } from 'react';
import { ToolsDock } from '../ui/ToolsDock';
import { Link, useNavigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Clock, Flag, Target, XCircle, Zap } from 'lucide-react';
import { blankPrompt, blankTemplateToMarkdown, blankTemplateToPlain, expectedAnswerText, explanationOf, grade, latexToReadable, newId, nowIso, XP, type Answer, type MockExamRecord, type Question } from '@sq/core';
import { useApp } from '../lib/app';
import { studyLink } from '../lib/studyLink';
import { useAchievementCheck } from '../lib/achievements';
import { useStudyTimer } from '../lib/useStudyTimer';
import { QuestionInput } from '../ui/questions';
import { ReportQuestionButton } from '../ui/ReportQuestion';
import type { ReportTarget } from '../lib/questionReport';
import { InlineMd, Markdown } from '../ui/Markdown';
import { Badge, Button, Card, Modal, Progress, Spinner, cx } from '../ui/kit';
import type { MockConfig, MockResult } from './ExamsPage';
import { coreText } from '../lib/coreText';
import { t } from '../lib/i18n';

/** Exam mode: no feedback until the end, optional countdown, then a full analysis. */
export function MockExamPage() {
  const { id } = useParams();
  const { repo } = useApp();
  const q = useQuery({
    queryKey: ['mock', id],
    queryFn: async () => {
      const rec = await repo.getMockExam(id!);
      if (!rec) return null;
      const questions = await repo.getQuestions(rec.questionIds);
      const units = new Map<string, string>();
      const found = [];
      for (const uid of new Set(questions.map((x) => x.unitId))) {
        const u = await repo.getUnit(uid);
        if (u) found.push(u);
      }
      // With several tracks, unit names can repeat ("Capítulo 1"): prefix the track name.
      const multi = new Set(found.map((u) => u.trackId)).size > 1;
      const trackTitles = new Map<string, string>();
      for (const u of found) {
        if (multi && !trackTitles.has(u.trackId)) trackTitles.set(u.trackId, (await repo.getTrack(u.trackId))?.title ?? '');
        units.set(u.id, multi ? `${trackTitles.get(u.trackId)} · ${u.title}` : u.title);
      }
      return { rec, questions, units };
    },
  });
  if (q.isLoading) return <div className="p-8"><Spinner /></div>;
  if (!q.data) return <div className="p-8 text-ink-400">{t('Simulado não encontrado.')}</div>;
  return q.data.rec.result ? <MockReport data={q.data} /> : <MockRunner data={q.data} />;
}

interface Data {
  rec: MockExamRecord;
  questions: Question[];
  units: Map<string, string>;
}

function MockRunner({ data }: { data: Data }) {
  const { repo, study } = useApp();
  const qc = useQueryClient();
  const checkAchievements = useAchievementCheck();
  const nav = useNavigate();
  const cfg = data.rec.config as MockConfig;
  const [idx, setIdx] = useState(0);
  // Questões do simulado; uma questão reportada que a IA refez entra no lugar (mesmo id).
  const [questions, setQuestions] = useState(data.questions);
  const [version, setVersion] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Answer | null>>({});
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const startedAt = useRef(data.rec.startedAt ? new Date(data.rec.startedAt).getTime() : Date.now());
  const [now, setNow] = useState(Date.now());
  const timer = useStudyTimer(cfg.trackIds[0] ?? null, null);
  const perQuestionStart = useRef(Date.now());
  const qTimes = useRef<Record<string, number>>({});

  useEffect(() => {
    if (!data.rec.startedAt) void repo.saveMockExam({ ...data.rec, startedAt: new Date(startedAt.current).toISOString() });
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const limitMs = cfg.timeLimitMin ? cfg.timeLimitMin * 60_000 : null;
  const left = limitMs ? Math.max(0, limitMs - (now - startedAt.current)) : null;
  useEffect(() => {
    if (left === 0 && !busy) void finish();
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (n: number) => {
    const q = questions[idx]!;
    qTimes.current[q.id] = (qTimes.current[q.id] ?? 0) + (Date.now() - perQuestionStart.current);
    perQuestionStart.current = Date.now();
    setIdx(n);
  };

  async function finish() {
    if (busy) return;
    setBusy(true);
    const q = questions[idx]!;
    qTimes.current[q.id] = (qTimes.current[q.id] ?? 0) + (Date.now() - perQuestionStart.current);
    const perQuestion: MockResult['perQuestion'] = [];
    for (const qq of questions) {
      const a = answers[qq.id];
      if (!a) {
        perQuestion.push({ questionId: qq.id, correct: false, score: 0 });
        continue;
      }
      // Records the attempt (mastery, spaced repetition) exactly like practice, in exam context.
      const out = await study.answer(qq, a, { context: 'mock_exam', sessionId: timer.sessionId.current, timeMs: qTimes.current[qq.id] ?? 0, hintsUsed: 0, firstTry: true });
      perQuestion.push({ questionId: qq.id, correct: out.result.correct, score: out.result.score });
    }
    const total = questions.length;
    const score = total ? perQuestion.reduce((s, p) => s + p.score, 0) / total : 0;
    const result: MockResult = { score, correct: perQuestion.filter((p) => p.correct).length, total, timeMs: Date.now() - startedAt.current, perQuestion };
    await repo.saveMockExam({ ...data.rec, answers: answers as Record<string, unknown>, result, finishedAt: nowIso(), startedAt: new Date(startedAt.current).toISOString() });
    await repo.addXp([{ id: newId('xp_'), amount: XP.mockExamPerQuestion * result.correct, reason: 'mock_exam', refId: data.rec.id, createdAt: nowIso() }]);
    if (cfg.planId && cfg.planItem) await repo.markPlanItemDone(cfg.planId, cfg.planItem.split('#')[0]!);
    await checkAchievements();
    await qc.invalidateQueries();
    nav(`/simulado/${data.rec.id}`, { replace: true });
  }

  const q = questions[idx]!;
  async function replaceQuestion(r: ReportTarget) {
    if (r.kind !== 'question') return;
    await repo.upsertQuestion(r.q);
    setQuestions((xs) => xs.map((x) => (x.id === r.q.id ? r.q : x)));
    setAnswers((s) => ({ ...s, [r.q.id]: null }));
    setVersion((v) => v + 1);
  }
  const answered = questions.filter((x) => answers[x.id]).length;
  return (
    <div className="flex min-h-full flex-col">
      <div className="sticky top-0 z-10 border-b border-ink-700 bg-ink-900/95 px-6 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center gap-4">
          <Link to="/provas" className="text-sm text-ink-400 hover:text-ink-100">{t('Sair')}</Link>
          <div className="min-w-0 flex-1 truncate text-sm font-semibold">{data.rec.name}</div>
          {left !== null && <span className={cx('flex items-center gap-1.5 font-mono text-sm font-semibold', left < 60_000 ? 'text-danger-400' : 'text-ink-200')}><Clock className="size-4" />{fmtClock(left)}</span>}
          <ToolsDock titles={[data.rec.name]} bodies={questions.map((x) => x.prompt)} lessonTitle={data.rec.name} />
          <Button size="sm" variant="secondary" onClick={() => setConfirm(true)}><Flag className="size-4" /> {t('Entregar')}</Button>
        </div>
      </div>
      <div className="mx-auto w-full max-w-4xl flex-1 px-6 py-6">
        <div className="mb-5 flex flex-wrap gap-1.5">
          {questions.map((x, i) => (
            <button key={x.id} onClick={() => go(i)} aria-label={t('Questão {n}', { n: i + 1 })} className={cx('size-8 rounded-lg text-xs font-semibold', i === idx ? 'bg-info-400 text-ink-950' : answers[x.id] ? 'bg-ink-600 text-ink-100' : 'bg-ink-800 text-ink-400')}>{i + 1}</button>
          ))}
        </div>
        <Progress value={answered / questions.length} className="mb-6" />
        <div className="mb-3 flex items-center gap-3 text-sm font-semibold text-ink-400">
          <span>{t('Questão {n} de {total}', { n: idx + 1, total: questions.length })}</span>
          <ReportQuestionButton key={q.id} className="ml-auto" target={{ kind: 'question', q }} source="mock_exam" onReplaced={replaceQuestion} />
        </div>
        <QuestionInput key={`${q.id}:${version}`} q={q} locked={false} initial={answers[q.id]} onChange={(a) => setAnswers((s) => ({ ...s, [q.id]: a }))} />
        {q.type === 'essay' && <p className="mt-2 text-xs text-ink-400">{t('Questões dissertativas não entram na nota automática.')}</p>}
      </div>
      <div className="sticky bottom-0 border-t border-ink-700 bg-ink-900 px-6 py-4">
        <div className="mx-auto flex max-w-4xl justify-between">
          <Button variant="ghost" disabled={idx === 0} onClick={() => go(idx - 1)}><ArrowLeft className="size-4" /> {t('Anterior')}</Button>
          {idx < questions.length - 1 ? <Button onClick={() => go(idx + 1)}>{t('Próxima')} <ArrowRight className="size-4" /></Button> : <Button onClick={() => setConfirm(true)}>{t('Entregar simulado')}</Button>}
        </div>
      </div>
      <Modal open={confirm} onClose={() => setConfirm(false)} title={t('Entregar simulado?')} footer={<><Button variant="ghost" onClick={() => setConfirm(false)}>{t('Continuar respondendo')}</Button><Button loading={busy} onClick={finish}>{t('Entregar')}</Button></>}>
        <p className="text-sm text-ink-300">{t('Você respondeu {feitas} de {total} questões.', { feitas: answered, total: questions.length })}{answered < questions.length && ' ' + t('Questões em branco contam como erradas.')}</p>
      </Modal>
    </div>
  );
}

function MockReport({ data }: { data: Data }) {
  const cfg = data.rec.config as MockConfig;
  const r = data.rec.result as MockResult;
  const pct = Math.round(r.score * 100);
  const hit = pct >= cfg.targetPct;
  const byUnit = new Map<string, { title: string; total: number; score: number }>();
  data.questions.forEach((q) => {
    const p = r.perQuestion.find((x) => x.questionId === q.id);
    const u = byUnit.get(q.unitId) ?? { title: data.units.get(q.unitId) ?? '', total: 0, score: 0 };
    u.total++;
    u.score += p?.score ?? 0;
    byUnit.set(q.unitId, u);
  });
  const weak = [...byUnit.entries()].filter(([, u]) => u.score / u.total < cfg.targetPct / 100).sort((a, b) => a[1].score / a[1].total - b[1].score / b[1].total);
  const answers = data.rec.answers as Record<string, Answer | null>;
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-8 sm:py-8">
      <Link to="/provas" className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-400 hover:text-ink-100"><ArrowLeft className="size-4" /> {t('Provas e simulados')}</Link>
      <Card className={cx('mb-6 flex flex-wrap items-center gap-6', hit ? 'border-brand-500/40' : 'border-danger-500/40')}>
        <div className={cx('font-titulo text-[64px] font-extrabold leading-none tracking-[-0.03em]', hit ? 'text-brand-300' : 'text-danger-400')}>{pct}%</div>
        <div className="flex-1">
          <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.015em]">{data.rec.name}</h1>
          <p className="text-sm text-ink-300">{hit ? t('{certas} de {total} corretas · {tempo} · meta {meta}% — alcançada!', { certas: r.correct, total: r.total, tempo: fmtClock(r.timeMs), meta: cfg.targetPct }) : t('{certas} de {total} corretas · {tempo} · meta {meta}% — faltaram {pontos} pontos', { certas: r.correct, total: r.total, tempo: fmtClock(r.timeMs), meta: cfg.targetPct, pontos: cfg.targetPct - pct })}</p>
        </div>
        <Badge tone="xp" className="px-3 py-1 text-sm"><Zap className="size-4" /> +{XP.mockExamPerQuestion * r.correct} XP</Badge>
        {/* Depois do simulado: montar uma trilha para estudar o que ficou abaixo da meta. */}
        <Link to={studyLink({ topic: data.rec.name, focus: weak.length ? t('Reforçar: {lista}.', { lista: weak.slice(0, 4).map(([, u]) => u.title).join(', ') }) : undefined, examId: cfg.examId })}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500/12 px-3 py-1.5 text-sm font-semibold text-brand-300 hover:bg-brand-500/20">
          <BookOpen className="size-4" /> {t('Estudar pra essa prova')}
        </Link>
      </Card>

      <div className="mb-6 grid gap-4 md:grid-cols-2">
        <Card>
          <div className="mb-3 text-sm font-semibold text-ink-200">{t('Desempenho por conteúdo')}</div>
          <ul className="space-y-3">
            {[...byUnit.entries()].map(([id, u]) => (
              <li key={id}>
                <div className="mb-1 flex justify-between text-sm"><span className="truncate">{u.title}</span><span className="text-ink-400">{Math.round((u.score / u.total) * 100)}%</span></div>
                <Progress value={u.score / u.total} color={u.score / u.total >= cfg.targetPct / 100 ? 'brand' : 'danger'} />
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink-200"><Target className="size-4" /> {t('Recomendações')}</div>
          {weak.length === 0 ? <p className="text-sm text-ink-300">{t('Você está acima da meta em todos os conteúdos. Mantenha as revisões em dia para não esquecer.')}</p> : (
            <ul className="space-y-2 text-sm text-ink-200">
              {weak.slice(0, 4).map(([uid, u]) => (
                <li key={uid}>{t('Reforce')} <b>{u.title}</b> ({Math.round((u.score / u.total) * 100)}%). <Link className="font-semibold text-brand-300" to={`/praticar/unidade?unit=${uid}&kind=reinforce${cfg.trackIds[0] ? `&track=${cfg.trackIds[0]}` : ''}`}>{t('Praticar agora →')}</Link></li>
              ))}
              <li className="text-ink-400">{t('Os conceitos que você errou entram nas próximas revisões automaticamente.')}</li>
            </ul>
          )}
        </Card>
      </div>

      <h2 className="mb-2 text-[24px] font-bold">{t('Correção')}</h2>
      <div className="border-t border-ink-700">
        {data.questions.map((q, i) => {
          const p = r.perQuestion.find((x) => x.questionId === q.id);
          const a = answers[q.id];
          const g = a && q.type !== 'essay' ? grade(q, a) : null;
          return (
            <details key={q.id} className="group border-b border-ink-700 py-4">
              <summary className="flex cursor-pointer list-none items-center gap-3">
                {p?.correct ? <CheckCircle2 className="size-5 shrink-0 text-brand-400" /> : <XCircle className="size-5 shrink-0 text-danger-400" />}
                <span className="text-sm font-semibold text-ink-400">{i + 1}.</span>
                <span className="min-w-0 flex-1 truncate text-sm">{questionSummary(q)}</span>
                {!a && <Badge>{t('em branco')}</Badge>}
              </summary>
              <div className="mt-3 space-y-2 border-t border-ink-700 pt-3 text-sm">
                <Markdown>{q.type === 'fill_blank' ? blankPrompt(q.prompt, q.template) || t('Complete:') : q.prompt}</Markdown>
                {q.type === 'fill_blank' && <Markdown className="text-ink-200">{blankTemplateToMarkdown(q.template, q.blanks.length)}</Markdown>}
                <div><b>{t('Resposta esperada:')}</b> <Markdown className="inline text-sm [&_p:only-child]:inline [&_p]:my-0">{expectedAnswerText(q)}</Markdown></div>
                {g?.feedback.map((f, k) => <InlineMd key={k}>{coreText(f)}</InlineMd>)}
                {explanationOf(q) && <Markdown className="text-ink-300">{explanationOf(q)}</Markdown>}
                {q.sourceRefs[0]?.page && <p className="text-xs text-ink-400">{t('Fonte: material, p. {pagina}', { pagina: q.sourceRefs[0].page })}</p>}
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}

/** One-line summary for the correction list (fill-in-the-blank prompts are generic, so show the sentence). */
function questionSummary(q: Question): string {
  if (q.type === 'fill_blank') return blankTemplateToPlain(q.template, q.blanks.length).replace(/[*`#]/g, '').slice(0, 160);
  return (/[\\$]/.test(q.prompt) ? latexToReadable(q.prompt.replace(/(?<!\\)\$/g, '')) : q.prompt.replace(/[*_`#]/g, '')).slice(0, 160);
}

function fmtClock(ms: number) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}
