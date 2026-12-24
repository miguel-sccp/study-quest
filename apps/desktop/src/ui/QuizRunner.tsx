import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, FileText, Lightbulb, XCircle, Zap } from 'lucide-react';
import { expectedAnswerText, PracticeSession, type Answer, type Attempt, type ConceptState, type GradeResult, type Question } from '@sq/core';
import { useApp } from '../lib/app';
import { QuestionInput, TYPE_LABEL } from './questions';
import { Markdown } from './Markdown';
import { Badge, Button, Progress, cx } from './kit';
import { TutorButton } from './Tutor';
import { NoCopy } from './NoCopy';
import { ReportQuestionButton } from './ReportQuestion';
import type { ReportTarget } from '../lib/questionReport';
import { coreText } from '../lib/coreText';
import { t } from '../lib/i18n';

export interface QuizResult {
  score: number;
  answered: number;
  correct: number;
  xp: number;
  newlyProficient: number;
  wrongQuestionIds: string[];
}

const RETRYABLE: Question['type'][] = ['short_answer', 'numeric', 'fill_blank', 'ordering', 'matching'];

export function QuizRunner({
  pool,
  concepts,
  goal,
  context,
  sessionId,
  onFinish,
  header,
  tools,
}: {
  pool: Question[];
  concepts: Map<string, ConceptState>;
  goal?: number;
  context: Attempt['context'];
  sessionId: string | null;
  onFinish: (r: QuizResult) => void;
  header?: React.ReactNode;
  /** Botão de ferramentas (calculadora, terminal...) que abre por cima, sem sair da questão. */
  tools?: React.ReactNode;
}) {
  const { study, repo } = useApp();
  const session = useMemo(() => new PracticeSession(pool, concepts, { goal }), [pool, concepts, goal]);
  const [q, setQ] = useState<Question | null>(() => session.next());
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [phase, setPhase] = useState<'answer' | 'self' | 'feedback'>('answer');
  const [result, setResult] = useState<GradeResult | null>(null);
  const [tries, setTries] = useState(0);
  const [hints, setHints] = useState(0);
  const [xp, setXp] = useState(0);
  const [gainedFlash, setGainedFlash] = useState(0);
  const [busy, setBusy] = useState(false);
  const [inputKey, setInputKey] = useState(0);
  const stats = useRef({ answered: 0, correct: 0, proficient: 0, wrong: new Set<string>() });
  const started = useRef(Date.now());

  useEffect(() => {
    started.current = Date.now();
  }, [q, inputKey]);

  if (!q) return null;
  const canRetry = !!result && !result.correct && tries === 1 && RETRYABLE.includes(q.type);
  const progress = Math.min(1, session.history.length / Math.max(1, session.goal));

  async function submit(a: Answer | null = answer) {
    if (!a || !q || busy) return;
    if (q.type === 'essay' && phase === 'answer') {
      setPhase('self');
      return;
    }
    setBusy(true);
    try {
      const out = await study.answer(q, a, { context, sessionId, timeMs: Date.now() - started.current, hintsUsed: hints, firstTry: tries === 0 });
      setTries((n) => n + 1);
      setResult(out.result);
      setXp((x) => x + out.xpGained);
      if (out.xpGained) {
        setGainedFlash(out.xpGained);
        setTimeout(() => setGainedFlash(0), 1200);
      }
      stats.current.proficient += out.newlyProficient.length;
      setPhase('feedback');
    } finally {
      setBusy(false);
    }
  }

  /** Questão reportada que a IA refez: guarda (mesmo id) e mostra a nova no lugar, do zero. */
  async function replaceCurrent(r: ReportTarget) {
    if (r.kind !== 'question') return;
    await repo.upsertQuestion(r.q);
    session.replace(r.q);
    setQ(r.q);
    setAnswer(null);
    setResult(null);
    setTries(0);
    setHints(0);
    setPhase('answer');
    setInputKey((k) => k + 1);
  }

  function retry() {
    setResult(null);
    setAnswer(null);
    setPhase('answer');
    setInputKey((k) => k + 1);
  }

  function next() {
    if (!q || !result) return;
    const final = result;
    const score = tries > 1 ? final.score * 0.5 : final.score;
    session.record(q, { ...final, score });
    stats.current.answered++;
    if (final.correct && tries === 1) stats.current.correct++;
    if (!final.correct || tries > 1) stats.current.wrong.add(q.id);
    const n = session.next();
    if (!n) {
      onFinish({ score: session.score, answered: stats.current.answered, correct: stats.current.correct, xp, newlyProficient: stats.current.proficient, wrongQuestionIds: [...stats.current.wrong] });
      return;
    }
    setQ(n);
    setAnswer(null);
    setResult(null);
    setTries(0);
    setHints(0);
    setPhase('answer');
    setInputKey((k) => k + 1);
  }

  const showAnswer = phase === 'feedback' && result && (result.correct || !canRetry);

  return (
    <div className="flex min-h-full flex-col">
      <div className="mx-auto flex w-full max-w-3xl items-center gap-4 px-4 pt-4 sm:px-6 sm:pt-6">
        {header}
        <Progress value={progress} className="h-3 flex-1" />
        <span className={cx('flex items-center gap-1 text-sm font-semibold text-xp-400 transition-transform', gainedFlash > 0 && 'animate-pop')}>
          <Zap className="size-4" /> {xp}
          {gainedFlash > 0 && <span className="text-xs">+{gainedFlash}</span>}
        </span>
        {tools}
      </div>

      <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {/* No celular as etiquetas não quebram no meio: se não couberem, o "Reportar questão" desce para a linha de baixo. */}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Badge tone="neutral" className="whitespace-nowrap">{t(TYPE_LABEL[q.type])}</Badge>
          {q.origin === 'heuristic' && <Badge tone="info" className="whitespace-nowrap">{t('do material')}</Badge>}
          {q.origin === 'ai' && <Badge tone="boss" className="whitespace-nowrap">{t('gerada por IA')}</Badge>}
          <ReportQuestionButton key={q.id} className="ml-auto" target={{ kind: 'question', q }} source={context} onReplaced={replaceCurrent} />
        </div>
        <div key={q.id + ':' + inputKey} className={cx('animate-fade-up', phase === 'feedback' && result && !result.correct && 'animate-shake', phase === 'feedback' && result?.correct && 'sq-correct')}>
          <QuestionInput q={q} locked={phase !== 'answer'} onChange={setAnswer} onSubmit={() => submit()} />
        </div>

        {phase === 'answer' && q.hints.length > 0 && (
          <NoCopy className="mt-6">
            {hints > 0 && (
              <ul className="mb-2 space-y-1.5">
                {q.hints.slice(0, hints).map((h, i) => <li key={i} className="flex gap-2 rounded-lg bg-xp-500/10 px-3 py-2 text-sm text-xp-400"><Lightbulb className="mt-0.5 size-4 shrink-0" /><Markdown className="[&_p]:my-0 text-xp-400">{h}</Markdown></li>)}
              </ul>
            )}
            {hints < q.hints.length && (
              <button className="text-sm font-medium text-ink-400 hover:text-xp-400" onClick={() => setHints((h) => h + 1)}>
                <Lightbulb className="mr-1 inline size-4" /> {hints ? t('Outra dica') : t('Pedir uma dica')} <span className="text-xs">{t('(vale menos XP)')}</span>
              </button>
            )}
          </NoCopy>
        )}

        {phase === 'self' && q.type === 'essay' && (
          <NoCopy className="mt-6 animate-fade-up rounded-2xl border border-ink-600 bg-ink-850 p-5">
            <div className="mb-2 text-sm font-semibold text-ink-200">{t('Compare com a resposta esperada')}</div>
            <Markdown className="text-sm">{q.modelAnswer}</Markdown>
            {q.rubric.length > 0 && (
              <>
                <div className="mt-3 text-sm font-semibold text-ink-200">{t('Pontos que deveriam aparecer')}</div>
                <ul className="mt-1 list-disc pl-5 text-sm text-ink-300">{q.rubric.map((r, i) => <li key={i}>{r}</li>)}</ul>
              </>
            )}
            <div className="mt-4 text-sm text-ink-300">{t('Quanto da sua resposta corresponde ao esperado?')}</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {[{ v: 0, l: t('Quase nada') }, { v: 0.5, l: t('Parcialmente') }, { v: 0.8, l: t('Quase tudo') }, { v: 1, l: t('Tudo') }].map((o) => (
                <Button key={o.v} variant="secondary" size="sm" onClick={() => answer && submit({ ...(answer as Extract<Answer, { type: 'essay' }>), selfScore: o.v })}>{o.l}</Button>
              ))}
            </div>
          </NoCopy>
        )}
      </div>

      <div className={cx('sticky bottom-0 border-t px-6 py-5', phase === 'feedback' && result ? (result.correct ? 'border-brand-500/30 bg-[#0f2a20]' : 'border-danger-500/30 bg-[#2b1416]') : 'border-ink-700 bg-ink-900')}>
        <div className="mx-auto flex max-w-3xl items-start gap-4">
          {phase === 'feedback' && result ? (
            <>
              <NoCopy className="min-w-0 flex-1 animate-fade-up">
                <div className={cx('flex items-center gap-2 text-lg font-bold', result.correct ? 'text-brand-300' : 'text-danger-400')}>
                  {result.correct ? <CheckCircle2 className="sq-check-pop size-6" /> : <XCircle className="size-6" />}
                  {result.correct ? (tries > 1 ? t('Agora sim!') : t('Correto!')) : result.score > 0 ? t('Parcialmente correto ({pct}%)', { pct: Math.round(result.score * 100) }) : canRetry ? t('Ainda não…') : t('Não foi dessa vez')}
                </div>
                <div className="mt-2 max-h-64 space-y-2 overflow-y-auto pr-2 text-sm">
                  {result.feedback.map((f, i) => <p key={i} className="text-ink-200">{coreText(f)}</p>)}
                  {canRetry && <p className="text-ink-300">{t('Releia o enunciado e tente outra vez — você ainda pode acertar.')}</p>}
                  {showAnswer && !result.correct && (
                    <div><span className="font-semibold text-ink-200">{t('Resposta esperada:')} </span><span className="whitespace-pre-line text-ink-100"><Markdown className="inline [&_p]:inline [&_p]:my-0">{expectedAnswerText(q)}</Markdown></span></div>
                  )}
                  {showAnswer && q.explanation && <Markdown className="text-sm text-ink-200">{q.explanation}</Markdown>}
                  {showAnswer && q.type === 'numeric' && q.solution && <details><summary className="cursor-pointer font-semibold text-ink-300">{t('Ver resolução')}</summary><Markdown className="text-sm">{q.solution}</Markdown></details>}
                  {showAnswer && q.sourceRefs[0]?.page && <p className="flex items-center gap-1 text-xs text-ink-400"><FileText className="size-3.5" /> {t('Fonte: material, página {page}', { page: q.sourceRefs[0].page })}</p>}
                </div>
              </NoCopy>
              <div className="flex shrink-0 flex-col gap-2">
                {canRetry ? (
                  <>
                    <Button onClick={retry} autoFocus>{t('Tentar novamente')}</Button>
                    <Button variant="ghost" onClick={() => setTries(2)}>{t('Ver resposta')}</Button>
                  </>
                ) : (
                  <Button onClick={next} autoFocus variant={result.correct ? 'primary' : 'danger'}>{t('Continuar')}</Button>
                )}
                {!result.correct && !canRetry && <TutorButton question={q} answer={answer} />}
              </div>
            </>
          ) : (
            <div className="flex w-full justify-end">
              <Button size="lg" disabled={!answer || busy || phase === 'self'} loading={busy} onClick={() => submit()}>
                {q.type === 'essay' ? t('Enviar resposta') : t('Verificar')}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
