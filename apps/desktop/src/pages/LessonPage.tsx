import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, BookOpen, FileText, Lightbulb, AlertTriangle, Sparkles, Swords, X, Zap, TrendingUp } from 'lucide-react';
import { BOSS_PASS_SCORE, PASS_SCORE, type Lesson, type LessonProgressStatus, type LessonSection, type Question, type TrackView, type Unit } from '@sq/core';
import { useApp } from '../lib/app';
import { useAchievementCheck } from '../lib/achievements';
import { useStudyTimer } from '../lib/useStudyTimer';
import { useProfile } from '../lib/settings';
import { QuizRunner, type QuizResult } from '../ui/QuizRunner';
import { Markdown } from '../ui/Markdown';
import { Badge, Button, Card, Spinner, cx, useToast } from '../ui/kit';
import { GenerateLessonButton } from '../ui/GenerateContent';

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
      const pool =
        lesson.kind === 'boss'
          ? (await repo.getQuestionsForUnits([unit.id])).filter((x) => x.type !== 'essay')
          : await repo.getQuestionsForLesson(lesson.id);
      return { lesson, unit, view, pool, status: view.statuses.get(lesson.id) ?? ('locked' as const) };
    },
  });
  if (q.isLoading) return <div className="p-8"><Spinner /></div>;
  if (!q.data) return <div className="p-8 text-ink-400">Lição não encontrada.</div>;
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
  const [phase, setPhase] = useState<'read' | 'quiz' | 'done'>('read');
  const [result, setResult] = useState<(QuizResult & { passed: boolean; bonus: number }) | null>(null);
  const timer = useStudyTimer(unit.trackId, lesson.id, status !== 'locked');
  const concepts = useMemo(() => view.concepts, [view]);
  const exit = () => nav(`/trilha/${unit.trackId}`);

  async function finish(r: QuizResult | null) {
    const score = r ? r.score : 1;
    const out = r ? await study.completeLesson(lesson, score) : await study.completeReading(lesson).then((x) => ({ passed: true, xpGained: x.xpGained }));
    if (out.passed && planId && planItem) {
      await repo.markPlanItemDone(planId, planItem.split('#')[0]!);
      if (planItem.includes('#')) await repo.markPlanItemDone(planId, planItem);
    }
    const goalXp = await study.checkDailyGoal(profile.dailyGoalMinutes);
    if (goalXp) toast(<span className="flex items-center gap-2"><Award className="size-4" /> Meta diária cumprida! +{goalXp} XP</span>, 'xp');
    setResult({ ...(r ?? { score: 1, answered: 0, correct: 0, xp: 0, newlyProficient: 0, wrongQuestionIds: [] }), passed: out.passed, bonus: out.xpGained + goalXp });
    setPhase('done');
    await checkAchievements();
    void qc.invalidateQueries();
  }

  if (status === 'locked')
    return (
      <Shell onExit={exit} title={lesson.title}>
        <Card className="mx-auto mt-16 max-w-lg text-center">
          <h2 className="text-lg font-semibold">Etapa bloqueada</h2>
          <p className="mt-2 text-sm text-ink-400">
            {boss ? 'O desafio final abre quando você conclui as lições da unidade e demonstra domínio suficiente dos conceitos.' : `Conclua a etapa anterior com pelo menos ${Math.round(PASS_SCORE * 100)}% de acertos para desbloquear esta.`}
          </p>
          <Button className="mt-5" onClick={exit}>Voltar para a trilha</Button>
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
        header={<button aria-label="Sair" onClick={exit} className="text-ink-400 hover:text-ink-100"><X className="size-6" /></button>}
      />
    );

  if (phase === 'done' && result)
    return (
      <Shell onExit={exit} title={lesson.title}>
        <ResultCard boss={boss} result={result} onContinue={exit} onRetry={() => { setResult(null); setPhase(boss ? 'quiz' : 'read'); }} />
      </Shell>
    );

  // Reading phase
  return (
    <Shell onExit={exit} title={lesson.title} subtitle={`${view.tree.track.title} · ${unit.title}`}>
      <div className="mx-auto max-w-3xl px-6 pb-32 pt-6">
        {boss ? (
          <Card className="mt-8 border-boss-500/40 bg-gradient-to-b from-boss-500/10 to-transparent py-10 text-center">
            <Swords className="mx-auto mb-3 size-12 text-boss-400" />
            <h1 className="text-2xl font-bold">Desafio final</h1>
            <p className="mx-auto mt-2 max-w-md text-sm text-ink-300">
              Questões misturadas de toda a unidade, sem indicar o assunto de cada uma. Acerte pelo menos {Math.round(BOSS_PASS_SCORE * 100)}% para vencer e liberar a próxima unidade.
            </p>
            {pool.length === 0 && <p className="mt-4 text-sm text-xp-400">Esta unidade ainda não tem questões. Gere exercícios com IA ou estude as lições.</p>}
          </Card>
        ) : (
          <>
            <h1 className="mb-1 text-2xl font-bold tracking-tight">{lesson.title}</h1>
            <div className="mb-6 flex items-center gap-2 text-sm text-ink-400">
              <BookOpen className="size-4" /> {lesson.estMinutes} min
              {lesson.status === 'needs_content' && <Badge tone="info">texto do material</Badge>}
              {lesson.origin === 'ai' && <Badge tone="boss">explicações geradas por IA</Badge>}
            </div>
            {lesson.status === 'needs_content' && (
              <div className="mb-6 flex items-center gap-3 rounded-xl border border-boss-500/30 bg-boss-500/10 px-4 py-3 text-sm">
                <Sparkles className="size-4 shrink-0 text-boss-400" />
                <span className="flex-1 text-ink-200">Esta lição mostra o texto do seu material. Gere explicações didáticas, exemplos e exercícios a partir dele.</span>
                <GenerateLessonButton lessonId={lesson.id} />
              </div>
            )}
            <div className="space-y-5">
              {lesson.sections.map((s, i) => <SectionCard key={i} s={s} />)}
              {lesson.sections.length === 0 && <p className="text-ink-400">Esta lição ainda não tem conteúdo.</p>}
            </div>
          </>
        )}
      </div>
      <div className="fixed inset-x-0 bottom-0 border-t border-ink-700 bg-ink-900/95 px-6 py-4 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
          <span className="text-sm text-ink-400">{pool.length ? (() => { const n = Math.min(boss ? 10 : 8, pool.length); return `${n} ${n === 1 ? 'questão' : 'questões'} a seguir`; })() : boss ? '' : 'Sem exercícios nesta lição'}</span>
          {pool.length > 0 ? (
            <Button size="lg" variant={boss ? 'boss' : 'primary'} onClick={() => setPhase('quiz')}>{boss ? 'Enfrentar o desafio' : 'Praticar'}</Button>
          ) : !boss ? (
            <Button size="lg" onClick={() => finish(null)}>Concluir leitura</Button>
          ) : null}
        </div>
      </div>
    </Shell>
  );
}

function Shell({ children, onExit, title, subtitle }: { children: React.ReactNode; onExit: () => void; title: string; subtitle?: string }) {
  return (
    <div className="min-h-full">
      <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-ink-700/70 bg-ink-900/90 px-6 py-3 backdrop-blur">
        <button aria-label="Sair da lição" onClick={onExit} className="text-ink-400 hover:text-ink-100"><X className="size-5" /></button>
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{title}</div>
          {subtitle && <div className="truncate text-xs text-ink-400">{subtitle}</div>}
        </div>
      </div>
      {children}
    </div>
  );
}

const SECTION_STYLE: Record<LessonSection['kind'], { label: string; icon?: React.ReactNode; cls: string }> = {
  intro: { label: 'Introdução', cls: 'border-ink-700' },
  explanation: { label: 'Explicação', cls: 'border-ink-700' },
  example: { label: 'Exemplo', icon: <Lightbulb className="size-4 text-brand-400" />, cls: 'border-brand-500/30 bg-brand-500/5' },
  analogy: { label: 'Analogia', icon: <Sparkles className="size-4 text-info-400" />, cls: 'border-info-400/30 bg-info-400/5' },
  curiosity: { label: 'Curiosidade', icon: <Sparkles className="size-4 text-boss-400" />, cls: 'border-boss-500/30 bg-boss-500/5' },
  tip: { label: 'Dica de memorização', icon: <Lightbulb className="size-4 text-xp-400" />, cls: 'border-xp-500/30 bg-xp-500/5' },
  common_mistake: { label: 'Erro comum', icon: <AlertTriangle className="size-4 text-danger-400" />, cls: 'border-danger-500/30 bg-danger-500/5' },
  summary: { label: 'Resumo', cls: 'border-ink-600 bg-ink-800/40' },
  source_text: { label: 'Texto do material', icon: <FileText className="size-4 text-ink-400" />, cls: 'border-ink-700 bg-ink-900/40' },
};

function SectionCard({ s }: { s: LessonSection }) {
  const st = SECTION_STYLE[s.kind] ?? SECTION_STYLE.explanation;
  return (
    <section className={cx('rounded-2xl border p-5', st.cls)}>
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-400">
        {st.icon} {s.title ?? st.label}
        {s.external && <Badge tone="info" className="normal-case tracking-normal">complemento externo ao material</Badge>}
      </div>
      <Markdown>{s.body}</Markdown>
      {s.sourceRefs?.[0]?.page && s.kind !== 'source_text' && <div className="mt-3 text-xs text-ink-400">Fonte: material, p. {s.sourceRefs[0].page}</div>}
    </section>
  );
}

function ResultCard({ boss, result, onContinue, onRetry }: { boss: boolean; result: QuizResult & { passed: boolean; bonus: number }; onContinue: () => void; onRetry: () => void }) {
  const pct = Math.round(result.score * 100);
  return (
    <div className="mx-auto max-w-lg px-6 py-14 text-center">
      <div className={cx('mx-auto mb-5 grid size-24 animate-pop place-items-center rounded-full', result.passed ? (boss ? 'bg-boss-500/20 text-boss-400' : 'bg-xp-500/20 text-xp-400') : 'bg-ink-700 text-ink-300')}>
        {result.passed ? (boss ? <Swords className="size-12" /> : <Award className="size-12" />) : <TrendingUp className="size-12" />}
      </div>
      <h1 className="text-2xl font-bold">{result.passed ? (boss ? 'Desafio vencido!' : 'Etapa concluída!') : 'Quase lá'}</h1>
      <p className="mt-2 text-ink-300">
        {result.answered ? `Você acertou ${pct}% (${result.correct} de ${result.answered} de primeira).` : 'Leitura concluída.'}
        {!result.passed && ` É preciso ${Math.round((boss ? BOSS_PASS_SCORE : PASS_SCORE) * 100)}% para avançar. Revise os pontos em que errou e tente de novo — as questões podem vir diferentes.`}
      </p>
      <div className="mt-6 flex justify-center gap-3">
        <Badge tone="xp" className="px-3 py-1 text-sm"><Zap className="size-4" /> +{result.xp + result.bonus} XP</Badge>
        {result.newlyProficient > 0 && <Badge tone="brand" className="px-3 py-1 text-sm">{result.newlyProficient} conceito(s) dominado(s)</Badge>}
      </div>
      <div className="mt-8 flex justify-center gap-3">
        {!result.passed && <Button variant="secondary" onClick={onRetry}>Tentar novamente</Button>}
        <Button onClick={onContinue}>Continuar</Button>
      </div>
    </div>
  );
}
