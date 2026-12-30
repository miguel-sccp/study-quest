import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ToolsDock } from '../ui/ToolsDock';
import { MathText } from '../ui/MathText';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Calculator as CalcIcon, Check, ChevronLeft, ChevronRight, Crown, Languages, Swords, X, Lock, Square, SquareTerminal, Volume2 } from 'lucide-react';
import { alsoCorrect, BOSS_PASS_SCORE, BOSS_READY_SCORE, PASS_SCORE, reliableQuestions, withoutStockOpening, withSelfCheck, type Lesson, type LessonProgressStatus, type LessonSection, type Question, type TrackView, type Unit } from '@sq/core';
import { useApp } from '../lib/app';
import { useAchievementCheck } from '../lib/achievements';
import { useStudyTimer } from '../lib/useStudyTimer';
import { useProfile } from '../lib/settings';
import { QuizRunner, type QuizResult } from '../ui/QuizRunner';
import katex from 'katex';
import 'katex/contrib/mhchem';
import { formulaLooksLikeCode, symbolTex } from '../lib/formulaDisplay';
import { InlineMd, Markdown } from '../ui/Markdown';
import { Button, Card, Spinner, cx, useToast } from '../ui/kit';
import { sectionText, speechSupported, useSpeaker } from '../lib/speech';
import { openPremiumSite, usePlan } from '../lib/premium';
import { GenerateLessonButton, PrepareTopicLesson } from '../ui/GenerateContent';
import { CodeTerminal } from '../ui/CodeTerminal';
import { ChessBoard } from '../ui/ChessBoard';
import { Translator } from '../ui/Translator';
import { Calculator } from '../ui/Calculator';
import { detectLessonTools, TOOL_NAMES, TOOL_PITCH, type ToolId } from '../lib/tools';
import { useSecureScreen } from '../lib/secureScreen';
import type { QuickCheck as QuickCheckData, ReportTarget } from '../lib/questionReport';
import { NoCopy } from '../ui/NoCopy';
import { ReportQuestionButton } from '../ui/ReportQuestion';
import { clearResume, loadResume, saveResume } from '../lib/lessonResume';
import { VideoLessonButton } from '../ui/VideoLessons';
import { Bubble } from '../ui/questions';
import { PeekCorner, PeekScene, type CatMood } from '../ui/PeekCat';
import { useCatBreed } from '../ui/CatBreedPicker';
import { PremiumAd } from '../ui/PremiumAd';
import { countLesson, takeAd, useAdAllowed } from '../lib/premiumAd';
import { t, tk, tn } from '../lib/i18n';

const TOOL_ICON: Record<ToolId, typeof SquareTerminal> = { terminal: SquareTerminal, tabuleiro: Crown, tradutor: Languages, calculadora: CalcIcon };


/** "Ouvir": lê o passo atual (ou a lição inteira) em voz alta. Recurso do Premium. */
function ListenButton({ text, stopKey }: { text: string; stopKey: string }) {
  const premium = !!usePlan();
  const speaker = useSpeaker();
  // Mudou de passo: para a leitura anterior.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => speaker.stop(), [stopKey]);
  if (!speechSupported) return null;
  if (!premium) {
    return (
      <button onClick={() => void openPremiumSite()} title={t('Ouvir a lição (Premium)')} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium text-ink-400 hover:bg-ink-800">
        <Lock className="size-3.5" /> {t('Ouvir')}
      </button>
    );
  }
  return (
    <button onClick={() => speaker.toggle(text)} aria-pressed={speaker.speaking} className={cx('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium hover:bg-ink-800', speaker.speaking ? 'text-brand-500' : 'text-ink-300 hover:text-ink-100')}>
      {speaker.speaking ? <Square className="size-3.5" /> : <Volume2 className="size-4" />} {speaker.speaking ? t('Parar') : t('Ouvir')}
    </button>
  );
}

export function LessonPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { repo, study } = useApp();
  const q = useQuery({
    queryKey: ['lesson', id],
    queryFn: async () => {
      const lesson = await repo.getLesson(id!);
      if (!lesson) return null;
      const unit = (await repo.getUnit(lesson.unitId))!;
      const view = (await study.trackView(unit.trackId))!;
      const pool = reliableQuestions(
        lesson.kind === 'boss'
          ? (await repo.getQuestionsForUnits([unit.id])).filter((x) => x.type !== 'essay')
          : withSelfCheck(await repo.getQuestionsForLesson(lesson.id)),
      );
      return { lesson, unit, view, pool, status: view.statuses.get(lesson.id) ?? ('locked' as const) };
    },
  });
  if (q.isLoading) return <div className="p-8"><Spinner /></div>;
  if (!q.data) return <div className="p-8 text-ink-400">{t('Lição não encontrada.')}</div>;
  return <LessonFlow key={id} data={q.data} planId={params.get('plan')} planItem={params.get('item')} />;
}

interface Data {
  lesson: Lesson;
  unit: Unit;
  view: TrackView;
  pool: Question[];
  status: LessonProgressStatus;
}

function LessonFlow({ data, planId, planItem }: { data: Data; planId: string | null; planItem: string | null }) {
  const { lesson, unit, view, pool, status } = data;
  const { repo, study } = useApp();
  const { profile } = useProfile();
  const qc = useQueryClient();
  const checkAchievements = useAchievementCheck();
  const nav = useNavigate();
  const toast = useToast();
  const boss = lesson.kind === 'boss';
  // Saiu ou recarregou no meio: volta para o passo ou a questão em que parou.
  const [resume] = useState(() => (status === 'locked' ? null : loadResume(lesson.id)));
  const [phase, setPhase] = useState<'read' | 'quiz' | 'done'>(resume?.phase === 'quiz' && resume.quiz && pool.length ? 'quiz' : 'read');
  const [again, setAgain] = useState(false);
  const [result, setResult] = useState<(QuizResult & { passed: boolean; bonus: number }) | null>(null);
  const timer = useStudyTimer(unit.trackId, lesson.id, status !== 'locked');
  const concepts = useMemo(() => view.concepts, [view]);
  const exit = () => nav(`/trilha/${unit.trackId}`);
  // Trilha publicada pelo professor numa turma: no Android, sem print nem gravação de tela durante a lição.
  const classTracks = useQuery({ queryKey: ['class-track-ids'], queryFn: async () => new Set((await repo.listClassTracks()).map((l) => l.trackId)) });
  useSecureScreen(!!classTracks.data?.has(unit.trackId));
  // Anúncio do próprio Premium: só depois de concluir, nunca em trilha de turma (veja lib/premiumAd.ts).
  const adOk = useAdAllowed() && !!classTracks.data && !classTracks.data.has(unit.trackId);
  const [ad, setAd] = useState<'no' | 'notice' | 'open'>('no');

  async function finish(r: QuizResult | null) {
    clearResume(lesson.id);
    const score = r ? r.score : 1;
    const out = r ? await study.completeLesson(lesson, score) : await study.completeReading(lesson).then((x) => ({ passed: true, xpGained: x.xpGained }));
    if (out.passed && planId && planItem) {
      await repo.markPlanItemDone(planId, planItem.split('#')[0]!);
      if (planItem.includes('#')) await repo.markPlanItemDone(planId, planItem);
    }
    const goalXp = await study.checkDailyGoal(profile.dailyGoalMinutes);
    if (goalXp) toast(<span className="flex items-center gap-2"><Award className="size-4" /> {t('Meta diária cumprida! +{xp} XP', { xp: goalXp })}</span>, 'xp');
    setResult({ ...(r ?? { score: 1, answered: 0, correct: 0, xp: 0, newlyProficient: 0, wrongQuestionIds: [] }), passed: out.passed, bonus: out.xpGained + goalXp });
    if (adOk && out.passed && countLesson().notice) setAd('notice');
    setPhase('done');
    await checkAchievements();
    void qc.invalidateQueries();
  }

  if (status === 'locked')
    return (
      <Shell onExit={exit} title={lesson.title}>
        <Card className="mx-auto mt-16 max-w-lg text-center">
          <h2 className="text-lg font-semibold">{t('Etapa bloqueada')}</h2>
          <p className="mt-2 text-sm text-ink-400">
            {boss ? t('O desafio abre quando você conclui as lições da unidade com média de {pct}% ou mais. Se ficou abaixo, refaça uma lição ou toque em Praticar unidade.', { pct: Math.round(BOSS_READY_SCORE * 100) }) : t('Conclua a etapa anterior com pelo menos {pct}% de acertos para desbloquear esta.', { pct: Math.round(PASS_SCORE * 100) })}
          </p>
          <Button className="mt-5" onClick={exit}>{t('Voltar para a trilha')}</Button>
        </Card>
      </Shell>
    );

  if (phase === 'quiz')
    return (
      <QuizRunner
        pool={pool}
        concepts={concepts}
        goal={boss ? Math.min(10, pool.length) : Math.min(8, pool.length)}
        context={boss ? 'boss' : 'lesson'}
        sessionId={timer.sessionId.current}
        onFinish={finish}
        resume={again ? null : resume?.quiz}
        onProgress={(quiz) => saveResume(lesson.id, { phase: 'quiz', quiz })}
        header={<button aria-label={t('Sair')} onClick={exit} className="text-ink-400 hover:text-ink-100"><X className="size-6" /></button>}
        tools={<ToolsDock titles={[view.tree.track.title, unit.title, lesson.title]} bodies={lesson.sections.map((s) => [s.body ?? '', s.formula ? `$${s.formula}$` : ''].join(' '))} lessonTitle={lesson.title} />}
      />
    );

  if (ad === 'open') return <PremiumAd onClose={exit} />;
  if (phase === 'done' && result)
    return (
      <Shell onExit={exit} title={lesson.title}>
        <ResultCard boss={boss} result={result} adNotice={ad === 'notice'} onContinue={() => (adOk && result.passed && takeAd() ? setAd('open') : exit())} onRetry={() => { setAgain(true); setResult(null); setPhase(boss ? 'quiz' : 'read'); }} />
      </Shell>
    );

  // Reading phase
  if (boss)
    return (
      <Shell onExit={exit} title={lesson.title} subtitle={`${view.tree.track.title} · ${unit.title}`}>
        <div className="mx-auto max-w-xl px-6 py-16 text-center">
          <span className="mx-auto grid size-16 place-items-center rounded-full bg-boss-500/12 text-boss-400"><Swords className="size-8" /></span>
          <h1 className="mt-6 text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{t('Desafio da unidade')}</h1>
          <p className="mx-auto mt-3 max-w-md text-[16px] leading-relaxed text-ink-300">
            {t('Questões misturadas de toda a unidade, sem dizer o assunto de cada uma. Acerte pelo menos {pct}% para vencer e liberar a próxima unidade.', { pct: Math.round(BOSS_PASS_SCORE * 100) })}
          </p>
          {pool.length === 0 && <p className="mt-4 text-sm text-xp-400">{t('Esta unidade ainda não tem questões. Estude as lições primeiro.')}</p>}
          {pool.length > 0 && <Button size="lg" variant="boss" className="mt-8" onClick={() => setPhase('quiz')}>{t('Enfrentar o desafio')}</Button>}
        </div>
      </Shell>
    );

  return (
    <StepReader
      key={lesson.status}
      lesson={lesson}
      subtitle={`${view.tree.track.title} · ${unit.title}`}
      onExit={exit}
      questions={pool.length ? Math.min(8, pool.length) : 0}
      startAt={again ? 0 : (resume?.step ?? 0)}
      onStep={(step) => saveResume(lesson.id, { phase: 'read', step })}
      onPractice={() => setPhase('quiz')}
      onFinishReading={() => finish(null)}
    />
  );
}

function Shell({ children, onExit, title, subtitle }: { children: React.ReactNode; onExit: () => void; title: string; subtitle?: string }) {
  return (
    <div className="flex min-h-full flex-col">
      <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-ink-700 bg-ink-900/85 px-6 py-3 backdrop-blur-xl">
        <button aria-label={t('Sair da lição')} onClick={onExit} className="rounded-full p-1.5 text-ink-400 hover:bg-ink-800 hover:text-ink-100"><X className="size-5" /></button>
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold"><MathText>{title}</MathText></div>
          {subtitle && <div className="truncate text-xs text-ink-400">{subtitle}</div>}
        </div>
      </div>
      {children}
    </div>
  );
}

/** The lesson shown one step (section) at a time, with quick checks and step-by-step examples. */
function StepReader({ lesson, subtitle, onExit, questions, startAt, onStep, onPractice, onFinishReading }: {
  lesson: Lesson; subtitle: string; onExit: () => void; questions: number; startAt: number; onStep: (step: number) => void; onPractice: () => void; onFinishReading: () => void;
}) {
  const { repo, study } = useApp();
  const breed = useCatBreed();
  const streak = useQuery({ queryKey: ['fire'], queryFn: async () => (await study.stats(1)).fire.count, staleTime: 60_000 }).data ?? 0;
  // Pergunta rápida reportada que a IA refez entra no lugar (e fica guardada na lição).
  const [sections, setSections] = useState(lesson.sections);
  // Lições antigas começavam todas com "Objetivo da lição. Nesta lição você vai aprender…".
  const steps = useMemo(() => sections.map(withoutStockOpening), [sections]);
  const [i, setI] = useState(() => Math.min(startAt, Math.max(0, lesson.sections.length - 1)));
  async function replaceCheck(k: number, check: QuickCheckData) {
    const next = sections.map((x, j) => (j === k ? { ...x, check } : x));
    await repo.updateLessonContent({ ...lesson, sections: next });
    setSections(next);
  }
  // A lesson that is only the material's text reads as one page; generated lessons go step by step.
  const plain = lesson.status === 'needs_content';
  // Lição de matéria e tema que a IA ainda não escreveu.
  const toPrepare = plain && lesson.origin === 'ai';
  const [all, setAll] = useState(plain);
  const total = Math.max(1, steps.length);
  const last = all || i >= steps.length - 1;
  const step = steps[i];
  // Ferramentinhas da matéria: terminalzinho, tabuleirozinho, tradutorzinho, calculadorazinha.
  const tools = useMemo(
    () => detectLessonTools([subtitle, lesson.title], steps.map((s) => [s.body ?? '', s.formula ? `$${s.formula}$` : ''].join(' '))),
    [subtitle, lesson.title, steps],
  );
  const [tool, setTool] = useState<ToolId | null>(null);
  // O gatinho espia na abertura e reage à pergunta rápida; nos passos de leitura ele não fica na frente do texto.
  const [checked, setChecked] = useState<{ step: number; right: boolean } | null>(null);
  const cat: { mood: CatMood; phrase?: string } | null = all || plain || tool ? null
    : checked?.step === i ? { mood: checked.right ? 'feliz' : 'calmo' }
    : i === 0 && (step?.body.length ?? 0) < 420 ? { mood: 'normal', phrase: t('Faz a lição que eu prometo não derrubar nada da mesa.') } : null;
  const lessonText = useMemo(() => steps.map(sectionText).join('\n').slice(0, 4000), [steps]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (all || (e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable]')) return;
      if (e.key === 'ArrowRight' && !last) setI((x) => x + 1);
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
    };
    addEventListener('keydown', h);
    return () => removeEventListener('keydown', h);
  }, [all, last]);
  useEffect(() => { document.querySelector('main')?.scrollTo({ top: 0 }); }, [i]);
  useEffect(() => { if (!plain) onStep(i); }, [i, plain]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex min-h-full flex-col">
      <div className="sticky top-0 z-10 border-b border-ink-700 bg-ink-900/85 backdrop-blur-xl">
        <div className="flex items-center gap-4 px-6 py-3">
          <button aria-label={t('Sair da lição')} onClick={onExit} className="rounded-full p-1.5 text-ink-400 hover:bg-ink-800 hover:text-ink-100"><X className="size-5" /></button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold"><MathText>{lesson.title}</MathText></div>
            <div className="truncate text-xs text-ink-400">{subtitle}</div>
          </div>
          {!toPrepare && steps.length > 0 && (
            <ListenButton stopKey={`${all}-${i}`} text={(all ? steps : step ? [step] : []).map(sectionText).join('. ')} />
          )}
          {!toPrepare && tools.list.map((tid) => {
            const Icon = TOOL_ICON[tid];
            return (
              <button key={tid} onClick={() => setTool((x) => (x === tid ? null : tid))} aria-pressed={tool === tid} title={t(TOOL_NAMES[tid])}
                className={cx('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium hover:bg-ink-800', tool === tid ? 'text-brand-500' : 'text-ink-300 hover:text-ink-100')}>
                <Icon className="size-4" /> <span className="hidden first-letter:uppercase sm:inline-block">{t(TOOL_NAMES[tid])}</span>
              </button>
            );
          })}
          {steps.length > 1 && !plain && (
            <button onClick={() => setAll((x) => !x)} className="rounded-full px-3 py-1.5 text-[13px] font-medium text-ink-300 hover:bg-ink-800 hover:text-ink-100">
              {all ? t('Ver em passos') : t('Ver lição inteira')}
            </button>
          )}
        </div>
        {!all && steps.length > 1 && (
          <div className="flex gap-1 px-6 pb-3" aria-label={t('Passo {i} de {total}', { i: i + 1, total })}>
            {steps.map((_, k) => (
              <button key={k} aria-label={t('Ir para o passo {n}', { n: k + 1 })} onClick={() => setI(k)} className="group h-3 flex-1 py-1">
                <span className={cx('block h-1 rounded-full transition-colors', k <= i ? 'bg-brand-500' : 'bg-ink-700 group-hover:bg-ink-600')} />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mx-auto w-full max-w-2xl flex-1 px-4 pb-36 pt-6 sm:px-6 sm:pt-10">
        {toPrepare && <PrepareTopicLesson lesson={lesson} />}
        {lesson.status === 'needs_content' && !toPrepare && (
          <div className="mb-8 flex flex-wrap items-center gap-3 rounded-2xl bg-ink-850 px-5 py-4">
            <span className="min-w-60 flex-1 text-[14px] text-ink-300">{t('Esta lição mostra só o texto do seu material. Gere uma lição interativa com explicações, fórmulas, exemplos passo a passo e exercícios.')}</span>
            <GenerateLessonButton lessonId={lesson.id} />
          </div>
        )}
        {steps.length === 0 && !toPrepare && <p className="text-ink-400">{t('Esta lição ainda não tem conteúdo.')}</p>}
        {/* Aviso de IA: uma vez, no começo da lição (as questões não levam mais etiqueta). */}
        {!plain && lesson.origin === 'ai' && steps.length > 0 && (all || i === 0) && (
          <p className="mb-6 border-l-4 border-ink-600 pl-3 text-[14px] leading-snug text-ink-400">{t('Esta lição foi escrita por IA. Se algo parecer errado, confira no livro ou com o professor.')}</p>
        )}
        {toPrepare ? null : all ? (
          <div className="space-y-14">{steps.map((s, k) => <StepView key={k} s={s} onReplaceCheck={(c) => replaceCheck(k, c)} />)}</div>
        ) : step ? (
          <div key={i} className="animate-fade-up">
            <StepView s={step} onReplaceCheck={(c) => replaceCheck(i, c)} onChecked={(right) => setChecked(right === null ? null : { step: i, right })} />
          </div>
        ) : null}
        {!toPrepare && tool === 'terminal' && tools.codeLang && <CodeTerminal initialLang={tools.codeLang} lessonTitle={lesson.title} lessonText={lessonText} onClose={() => setTool(null)} />}
        {!toPrepare && tool === 'tabuleiro' && <ChessBoard onClose={() => setTool(null)} />}
        {!toPrepare && tool === 'tradutor' && <Translator studied={tools.language ?? 'en'} onClose={() => setTool(null)} />}
        {!toPrepare && tool === 'calculadora' && <Calculator onClose={() => setTool(null)} />}
        {!toPrepare && !tool && last && tools.list.length > 0 && (
          <div className="mt-12 space-y-2">
            {tools.list.map((tid) => {
              const Icon = TOOL_ICON[tid];
              return (
                <button key={tid} onClick={() => setTool(tid)} className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-ink-600 px-5 py-4 text-left text-[15px] text-ink-300 hover:border-brand-500 hover:text-ink-100">
                  <Icon className="size-5 text-brand-400" /> {t(TOOL_PITCH[tid])}
                </button>
              );
            })}
          </div>
        )}
        {/* Videoaula: só no último passo (nunca no meio da lição). */}
        {!toPrepare && last && steps.length > 0 && <VideoLessonButton lesson={lesson} trackTitle={subtitle.split(' · ')[0] ?? ''} />}
      </div>

      {!toPrepare && <div className="fixed inset-x-0 bottom-0 border-t border-ink-700 bg-ink-900/90 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl sm:px-6 sm:py-4">
        {cat && <PeekCorner key={`${i}-${cat.mood}`} streak={streak} breed={breed} mood={cat.mood} phrase={cat.phrase} />}
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-4">
          {!all && i > 0 ? (
            <Button variant="secondary" size="lg" onClick={() => setI(i - 1)}><ChevronLeft className="size-4" /> {t('Voltar')}</Button>
          ) : (
            <span className="text-[13px] text-ink-400">{t('{n} min', { n: lesson.estMinutes })}{!all && steps.length > 1 ? <> · {tn(steps.length, '{n} passo', '{n} passos')}</> : ''}</span>
          )}
          {!all && steps.length > 1 && <span className="hidden text-[13px] tabular-nums text-ink-400 sm:block">{t('{i} de {total}', { i: i + 1, total })}</span>}
          {!last ? (
            <Button size="lg" onClick={() => setI(i + 1)}>{t('Continuar')} <ChevronRight className="size-4" /></Button>
          ) : questions > 0 ? (
            <Button size="lg" onClick={onPractice}>{tn(questions, 'Praticar · {n} questão', 'Praticar · {n} questões')}</Button>
          ) : (
            <Button size="lg" onClick={onFinishReading}>{t('Concluir leitura')}</Button>
          )}
        </div>
      </div>}
    </div>
  );
}

const KIND_LABEL: Record<LessonSection['kind'], string> = {
  intro: tk('Introdução'),
  explanation: tk('Explicação'),
  example: tk('Exemplo'),
  analogy: tk('Analogia'),
  curiosity: tk('Curiosidade'),
  tip: tk('Dica para lembrar'),
  common_mistake: tk('Erro comum'),
  summary: tk('Resumo'),
  source_text: tk('Texto do material'),
  formula: tk('Fórmula'),
  worked_example: tk('Exemplo resolvido'),
  check: tk('Pergunta rápida'),
};

const KIND_TONE: Partial<Record<LessonSection['kind'], string>> = {
  example: 'text-brand-400',
  worked_example: 'text-brand-400',
  formula: 'text-info-400',
  check: 'text-boss-400',
  tip: 'text-xp-400',
  common_mistake: 'text-danger-400',
  analogy: 'text-info-400',
  curiosity: 'text-boss-400',
};

function StepView({ s, onReplaceCheck, onChecked }: { s: LessonSection; onReplaceCheck?: (c: QuickCheckData) => Promise<void>; onChecked?: (right: boolean | null) => void }) {
  const title = s.title && s.title !== KIND_LABEL[s.kind] ? s.title : undefined;
  return (
    <section className="sq-lesson">
      <div className={cx('flex items-center gap-2 font-titulo text-[16px] font-bold', KIND_TONE[s.kind] ?? 'text-ink-400')}>
        {KIND_LABEL[s.kind] ? t(KIND_LABEL[s.kind]) : t('Explicação')}
        {s.external && <span className="font-normal text-ink-400">{t('· complemento, não está no material')}</span>}
      </div>
      {s.kind === 'check' && s.check ? (
        <>
          <QuickCheck key={s.check.prompt} check={s.check} onChecked={onChecked} />
          <div className="mt-4 flex justify-end">
            <ReportQuestionButton target={{ kind: 'check', check: s.check }} source="check" onReplaced={onReplaceCheck ? async (r: ReportTarget) => { if (r.kind === 'check') await onReplaceCheck(r.check); } : undefined} />
          </div>
        </>
      ) : (
        <>
          <h2 className="mt-1 text-[34px] font-extrabold leading-[1.04] tracking-[-0.02em] text-balance sm:text-[42px]">{title ? <MathText>{title}</MathText> : t(KIND_LABEL[s.kind])}</h2>
          {s.kind === 'formula' && s.formula && <FormulaCard formula={s.formula} variables={s.variables ?? []} />}
          {s.body && <Markdown className="sq-lesson-text mt-4 text-[17px] leading-8">{s.body}</Markdown>}
          {s.kind === 'worked_example' && s.steps && <WorkedSteps steps={s.steps} />}
        </>
      )}
      {s.sourceRefs?.[0]?.page && s.kind !== 'source_text' && <div className="mt-6 text-[13px] text-ink-400">{t('Fonte: material, p. {page}', { page: s.sourceRefs[0].page })}</div>}
    </section>
  );
}

/** KaTeX with HTML commands disabled (trust: false), so the output is safe to inject. */
function tex(src: string, display: boolean) {
  return katex.renderToString(src, { displayMode: display, throwOnError: false, strict: 'ignore', trust: false });
}

function FormulaCard({ formula, variables }: { formula: string; variables: { symbol: string; meaning: string }[] }) {
  const [on, setOn] = useState<number | null>(null);
  const code = formulaLooksLikeCode(formula);
  return (
    <div className="mt-5 overflow-hidden rounded-[6px] border border-ink-700" data-testid="formula-card">
      {code ? (
        // Comando ou código: letra de máquina, quebra a linha em vez de passar da tela.
        <pre className="sq-lousa px-5 py-7 text-center font-mono text-[17px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] sm:px-6 sm:py-9 sm:text-[22px]"><code>{formula}</code></pre>
      ) : (
        <FitFormula formula={formula} />
      )}
      {variables.length > 0 && (
        <ul className="divide-y divide-ink-700">
          {variables.map((v, k) => (
            <li key={k}>
              <button type="button" onMouseEnter={() => setOn(k)} onMouseLeave={() => setOn(null)} onFocus={() => setOn(k)} onBlur={() => setOn(null)}
                className={cx('flex w-full flex-wrap items-center gap-x-5 gap-y-1 px-5 py-3 text-left transition-colors sm:px-6', on === k && 'bg-ink-800')}>
                {code ? (
                  <code className="min-w-12 max-w-full shrink-0 font-mono text-[15px] text-info-400 [overflow-wrap:anywhere]">{v.symbol}</code>
                ) : (
                  <span className="min-w-12 max-w-full shrink-0 overflow-x-auto overflow-y-hidden text-center text-[19px] text-info-400" dangerouslySetInnerHTML={{ __html: tex(symbolTex(v.symbol), false) }} />
                )}
                <span className="min-w-[10rem] flex-1 text-[15px] text-ink-200">{v.meaning}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Fórmula grande que diminui sozinha até caber na largura do cartão (no celular); se nem assim couber, rola só dentro do cartão. */
function FitFormula({ formula }: { formula: string }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(34);
  const html = useMemo(() => tex(formula, true), [formula]);
  useLayoutEffect(() => {
    const fit = () => {
      const b = box.current, i = inner.current;
      if (!b || !i) return;
      let px = 34;
      i.style.fontSize = `${px}px`;
      const cs = getComputedStyle(b);
      const room = b.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      while (px > 15 && i.scrollWidth > room) {
        px -= 1;
        i.style.fontSize = `${px}px`;
      }
      setSize(px);
    };
    fit();
    const ro = new ResizeObserver(fit);
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, [html]);
  return (
    <div ref={box} data-formula-box className="sq-lousa overflow-x-auto overflow-y-hidden px-5 py-8 sm:px-6 sm:py-11">
      <div ref={inner} style={{ fontSize: size }} className="mx-auto w-max min-w-full text-center [&_.katex-display]:my-0 [&_.katex-display]:overflow-visible" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}

function WorkedSteps({ steps }: { steps: string[] }) {
  const [shown, setShown] = useState(0);
  return (
    <div className="mt-6">
      {shown === 0 && <p className="mb-3 text-[15px] text-ink-400">{t('Tente resolver antes de ver a resolução.')}</p>}
      <ol className="space-y-3">
        {steps.slice(0, shown).map((st, k) => (
          <li key={k} className="animate-fade-up flex items-start gap-4 border-t border-ink-700 pt-4">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-campo font-titulo text-[17px] font-bold text-white">{k + 1}</span>
            <div className="min-w-0 flex-1 pt-0.5 text-[17px] leading-7 text-ink-100"><InlineMd inherit>{st}</InlineMd></div>
          </li>
        ))}
      </ol>
      {shown < steps.length && (
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" onClick={() => setShown(shown + 1)}>{shown === 0 ? t('Ver o primeiro passo') : t('Próximo passo')}</Button>
          {steps.length - shown > 1 && <Button variant="ghost" onClick={() => setShown(steps.length)}>{t('Mostrar tudo')}</Button>}
        </div>
      )}
    </div>
  );
}

function QuickCheck({ check, onChecked }: { check: NonNullable<LessonSection['check']>; onChecked?: (right: boolean | null) => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  // Opção de mesmo valor escrita de outro jeito também vale (lições antigas ainda têm perguntas assim).
  const fits = (k: number) => k === check.correct || alsoCorrect(check.prompt, check.options, [check.correct], k);
  const right = picked !== null && fits(picked);
  const pick = (k: number | null) => { setPicked(k); onChecked?.(k === null ? null : fits(k)); };
  return (
    <NoCopy>
      <div className="mt-1 font-titulo text-[28px] font-extrabold leading-[1.12] tracking-[-0.015em] text-ink-100 sm:text-[32px]"><InlineMd inherit>{check.prompt}</InlineMd></div>
      <div className="mt-6" role="radiogroup" aria-label={t('Opções')}>
        {check.options.map((o, k) => {
          const state = picked === null ? 'idle' : k === check.correct || (right && k === picked) ? 'right' : k === picked ? 'wrong' : 'dim';
          return (
            <button key={k} type="button" role="radio" aria-checked={picked === k} disabled={picked !== null} onClick={() => pick(k)}
              data-marcada={picked === k || state === 'right'} data-marca={state === 'right' ? 'certa' : state === 'wrong' ? 'errada' : undefined} data-apagada={state === 'dim'}
              className={cx('sq-op text-[17px] leading-6 text-ink-100', state === 'right' && picked === k && 'sq-correct', state === 'wrong' && 'animate-shake')}>
              <Bubble>{String.fromCharCode(65 + k)}</Bubble>
              <span className="min-w-0 flex-1"><InlineMd inherit>{o}</InlineMd></span>
              {state === 'right' && <Check aria-hidden className="sq-check-pop size-6 shrink-0 text-brand-400" strokeWidth={2.6} />}
              {state === 'wrong' && <X aria-hidden className="size-6 shrink-0 text-danger-400" strokeWidth={2.6} />}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <div className="animate-fade-up mt-5">
          <div className={cx('font-titulo text-[22px] font-extrabold', right ? 'text-brand-400' : 'text-danger-400')}>{right ? t('Isso mesmo!') : t('Não exatamente.')}</div>
          {check.explanation && <div className="mt-1 text-[17px] leading-7 text-ink-200"><InlineMd inherit>{check.explanation}</InlineMd></div>}
          {!right && <button className="mt-2 text-[14px] font-medium text-brand-400 hover:underline" onClick={() => pick(null)}>{t('Tentar de novo')}</button>}
        </div>
      )}
    </NoCopy>
  );
}

function ResultCard({ boss, result, adNotice, onContinue, onRetry }: { boss: boolean; result: QuizResult & { passed: boolean; bonus: number }; adNotice: boolean; onContinue: () => void; onRetry: () => void }) {
  const pct = Math.round(result.score * 100);
  const { study } = useApp();
  const breed = useCatBreed();
  const streak = useQuery({ queryKey: ['fire'], queryFn: async () => (await study.stats(1)).fire.count }).data ?? 0;
  return (
    <div className="sq-campo flex flex-1 flex-col justify-center px-4 py-10">
      <PeekScene streak={streak} breed={breed} mood={result.passed ? 'feliz' : 'calmo'} className="mx-auto max-w-[480px]"
        phrase={result.passed ? t('Você terminou! Eu nunca duvidei. Quase nunca.') : t('Respira. A questão não morde. Eu talvez.')}>
        <h1 className="text-[36px] font-extrabold leading-none tracking-[-0.025em] sm:text-[42px]">{result.passed ? (boss ? t('Desafio vencido!') : t('Etapa concluída!')) : t('Quase lá')}</h1>
        <p className="mt-3 text-[16px] leading-relaxed text-ink-300">
          {result.answered ? t('Você acertou {pct}% ({correct} de {answered} de primeira).', { pct, correct: result.correct, answered: result.answered }) : t('Leitura concluída.')}
          {!result.passed && <> {t('É preciso {pct}% para avançar. Revise os pontos em que errou e tente de novo. As questões podem mudar.', { pct: Math.round((boss ? BOSS_PASS_SCORE : PASS_SCORE) * 100) })}</>}
        </p>
        <div className="mt-4 flex flex-wrap items-baseline gap-x-5 gap-y-1 font-titulo">
          <span className="animate-pop text-[34px] font-extrabold leading-none tracking-[-0.02em] text-xp-400">+{result.xp + result.bonus} XP</span>
          {result.newlyProficient > 0 && <span className="text-[17px] font-bold text-brand-400">{tn(result.newlyProficient, '{n} conceito dominado', '{n} conceitos dominados')}</span>}
        </div>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Button size="lg" className="sm:flex-1" onClick={onContinue}>{t('Continuar')}</Button>
          {!result.passed && <Button size="lg" variant="secondary" className="sm:flex-1" onClick={onRetry}>{t('Tentar novamente')}</Button>}
        </div>
        {adNotice && <p className="mt-4 text-[14px] leading-snug text-ink-400">{t('Aviso: na conta grátis, o app agora mostra um anúncio do próprio Premium a cada 3 lições. Nenhum dado seu vai para outras empresas por causa dele.')}</p>}
      </PeekScene>
    </div>
  );
}
