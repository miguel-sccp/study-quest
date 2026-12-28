import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, FileText, Lightbulb, XCircle, Zap } from 'lucide-react';
import { expectedAnswerText, explanationOf, PracticeSession, type Answer, type Attempt, type ConceptState, type GradeResult, type Question } from '@sq/core';
import { useApp } from '../lib/app';
import { QuestionInput, TYPE_LABEL } from './questions';
import { InlineMd, Markdown } from './Markdown';
import { Badge, Button, Progress, cx } from './kit';
import { TutorButton } from './Tutor';
import { NoCopy } from './NoCopy';
import { ReportQuestionButton } from './ReportQuestion';
import type { ReportTarget } from '../lib/questionReport';
import type { QuizResume } from '../lib/lessonResume';
import { coreText } from '../lib/coreText';
import { t, tk } from '../lib/i18n';
import { PeekCorner } from './PeekCat';
import { useCatBreed } from './CatBreedPicker';
import { useQuery } from '@tanstack/react-query';

export interface QuizResult {
  score: number;
  answered: number;
  correct: number;
  xp: number;
  newlyProficient: number;
  wrongQuestionIds: string[];
}

/** Falas do gatinho na correção: só das 20 aprovadas (lib/catPhrases.ts). No erro ele é gentil. */
const SAY_RIGHT = [tk('Cada acerto me deixa mais poderoso. Digo, orgulhoso.'), tk('Mais uma? Eu sabia que você ia dizer sim.'), tk('Você melhorou tanto. Meu plano está funcionando.')];
const SAY_WRONG = tk('Respira. A questão não morde. Eu talvez.');

/** Tempo parado na mesma questão até o gatinho oferecer a dica. */
const SLOW_MS = 45_000;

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
  resume,
  onProgress,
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
  /** Onde parou da última vez, e o aviso a cada mudança para guardar (lição e desafio). */
  resume?: QuizResume | null;
  onProgress?: (r: QuizResume) => void;
}) {
  const { study, repo } = useApp();
  const breed = useCatBreed();
  const streak = useQuery({ queryKey: ['fire'], queryFn: async () => (await study.stats(1)).fire.count, staleTime: 60_000 }).data ?? 0;
  const session = useMemo(() => new PracticeSession(pool, concepts, { goal }), [pool, concepts, goal]);
  // Volta para a questão em que parou; se as questões mudaram (lição refeita), começa do zero.
  const [start] = useState(() => {
    const back = resume ? session.restore(resume.session) : null;
    return { q: back ?? session.next(), from: back ? resume! : null };
  });
  const from = start.from;
  const [q, setQ] = useState<Question | null>(start.q);
  const [answer, setAnswer] = useState<Answer | null>(from?.last?.answer ?? null);
  const [initial, setInitial] = useState<Answer | null>(from?.last?.answer ?? null);
  const [phase, setPhase] = useState<'answer' | 'self' | 'feedback'>(from?.last ? 'feedback' : 'answer');
  const [result, setResult] = useState<GradeResult | null>(from?.last?.result ?? null);
  const [tries, setTries] = useState(from?.tries ?? 0);
  const [hints, setHints] = useState(from?.hints ?? 0);
  const [xp, setXp] = useState(from?.xp ?? 0);
  const [gainedFlash, setGainedFlash] = useState(0);
  const [busy, setBusy] = useState(false);
  const [inputKey, setInputKey] = useState(0);
  const stats = useRef({ answered: from?.answered ?? 0, correct: from?.correct ?? 0, proficient: from?.proficient ?? 0, wrong: new Set<string>(from?.wrong ?? []) });
  const started = useRef(Date.now());

  useEffect(() => {
    started.current = Date.now();
  }, [q, inputKey]);

  // Guarda onde está a cada questão, tentativa e dica.
  useEffect(() => {
    if (!q || !onProgress) return;
    const s = stats.current;
    onProgress({
      session: session.snapshot(), xp, tries, hints, answered: s.answered, correct: s.correct, proficient: s.proficient, wrong: [...s.wrong],
      last: phase === 'feedback' && result && answer ? { answer, result } : null,
    });
  }, [q, xp, tries, hints, phase, result]); // eslint-disable-line react-hooks/exhaustive-deps
  // Demorou bastante ou acabou de errar: o gatinho aparece oferecendo a dica da questão.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (phase !== 'answer') return;
    const id = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(id);
  }, [q?.id, phase, inputKey]);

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
    setInitial(null);
    setResult(null);
    setTries(0);
    setHints(0);
    setPhase('answer');
    setInputKey((k) => k + 1);
  }

  /** Tenta de novo a partir do que o aluno já tinha feito (a ordem montada, os pares, o texto). */
  function retry() {
    setResult(null);
    setInitial(answer);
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
    setInitial(null);
    setResult(null);
    setTries(0);
    setHints(0);
    setPhase('answer');
    setInputKey((k) => k + 1);
  }

  // O gatinho comenta de vez em quando (1º acerto e depois um sim, dois não), para não cansar.
  const seen = session.history.length;
  const phrase = phase !== 'feedback' || !result ? undefined : result.correct ? (seen % 3 === 0 ? t(SAY_RIGHT[Math.floor(seen / 3) % SAY_RIGHT.length]!) : undefined) : tries === 1 && stats.current.wrong.size === 0 ? t(SAY_WRONG) : undefined;
  const byAi = pool.some((x) => x.origin === 'ai');

  const offerHint = phase === 'answer' && hints < q.hints.length && (slow || tries > 0);

  const showAnswer = phase === 'feedback' && result && (result.correct || !canRetry);

  return (
    <div className="flex min-h-full flex-col">
      <div className="mx-auto flex w-full max-w-3xl items-center gap-4 px-4 pt-4 sm:px-6 sm:pt-6">
        {header}
        <Progress value={progress} className="h-3 flex-1" />
        <span className={cx('flex items-center gap-1 font-titulo text-[17px] font-bold text-xp-400 transition-transform', gainedFlash > 0 && 'animate-pop')}>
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
          <ReportQuestionButton key={q.id} className="ml-auto" target={{ kind: 'question', q }} source={context} onReplaced={replaceCurrent} />
        </div>
        {/* Aviso de IA: uma vez, no começo. Na lição ele já apareceu na leitura, então não repete. */}
        {byAi && seen === 0 && context !== 'lesson' && <p className="mb-5 border-l-4 border-ink-600 pl-3 text-[14px] leading-snug text-ink-400">{t('Estas questões foram escritas por IA. Se uma parecer errada, toque em Reportar questão.')}</p>}
        <div key={q.id + ':' + inputKey} className={cx('animate-fade-up', phase === 'feedback' && result && !result.correct && 'animate-shake', phase === 'feedback' && result?.correct && 'sq-correct')}>
          <QuestionInput q={q} locked={phase !== 'answer'} initial={initial} onChange={setAnswer} onSubmit={() => submit()} />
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

      <div className={cx('sticky bottom-0 z-10 border-t px-4 py-4 sm:px-6 sm:py-5', phase === 'feedback' && result ? (result.correct ? 'border-brand-500/30 sq-bar-right' : 'border-danger-500/30 sq-bar-wrong') : 'border-ink-700 bg-ink-900')}>
        {offerHint && <PeekCorner streak={streak} breed={breed} mood="calmo" phrase={hints ? t('Outra dica') : t('Pedir uma dica')} onTap={() => setHints((h) => h + 1)} />}
        {phase === 'feedback' && result && <PeekCorner key={q.id + tries} streak={streak} breed={breed} mood={result.correct ? 'feliz' : 'calmo'} phrase={phrase} />}
        <div className={cx('mx-auto flex max-w-3xl gap-4', phase === 'feedback' && 'flex-col sm:flex-row sm:items-start')}>
          {phase === 'feedback' && result ? (
            <>
              <NoCopy className="min-w-0 flex-1 animate-fade-up max-sm:w-full">
                <div className={cx('flex items-center gap-2 font-titulo text-[23px] font-extrabold leading-tight tracking-[-0.01em]', result.correct ? 'text-brand-300' : 'text-danger-400')}>
                  {result.correct ? <CheckCircle2 className="sq-check-pop size-6" /> : <XCircle className="size-6" />}
                  {result.correct ? (tries > 1 ? t('Agora sim!') : t('Acertou!')) : result.score > 0 ? t('Acertou uma parte ({pct}%)', { pct: Math.round(result.score * 100) }) : canRetry ? t('Ainda não…') : t('Não foi dessa vez')}
                </div>
                <div className="mt-2 max-h-64 space-y-2 overflow-y-auto pr-2 text-[16px] text-ink-200">
                  {/* No primeiro erro, só o aviso que não conta a resposta. */}
                  {(canRetry ? (result.retryFeedback ?? result.feedback) : result.feedback).map((f, i) => <InlineMd key={i} inherit>{coreText(f)}</InlineMd>)}
                  {canRetry && <p className="text-ink-300">{t('Leia de novo com calma. Você ainda tem uma chance.')}</p>}
                  {showAnswer && !result.correct && (
                    <div><span className="font-semibold text-ink-200">{t('Resposta esperada:')} </span><span className="whitespace-pre-line text-ink-100"><Markdown className="inline [&_p]:inline [&_p]:my-0">{expectedAnswerText(q)}</Markdown></span></div>
                  )}
                  {showAnswer && explanationOf(q) && <Markdown className="text-sm text-ink-200">{explanationOf(q)}</Markdown>}
                  {showAnswer && q.type === 'numeric' && q.solution && <details><summary className="cursor-pointer font-semibold text-ink-300">{t('Ver resolução')}</summary><Markdown className="text-sm">{q.solution}</Markdown></details>}
                  {showAnswer && q.sourceRefs[0]?.page && <p className="flex items-center gap-1 text-xs text-ink-400"><FileText className="size-3.5" /> {t('Fonte: material, página {page}', { page: q.sourceRefs[0].page })}</p>}
                </div>
              </NoCopy>
              <div className="flex shrink-0 flex-col gap-1 sm:gap-2">
                {canRetry ? (
                  <>
                    <Button size="lg" onClick={retry} autoFocus>{t('Tentar novamente')}</Button>
                    <Button variant="ghost" onClick={() => setTries(2)}>{t('Ver resposta')}</Button>
                  </>
                ) : (
                  <Button size="lg" onClick={next} autoFocus>{t('Continuar')}</Button>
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
