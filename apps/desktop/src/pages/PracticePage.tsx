import { useState } from 'react';
import { ToolsDock } from '../ui/ToolsDock';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, CheckCircle2, RotateCcw, X } from 'lucide-react';
import { newId, nowIso, reliableQuestions, withSelfCheck, XP, type Question } from '@sq/core';
import { useApp } from '../lib/app';
import { useAchievementCheck } from '../lib/achievements';
import { useStudyTimer } from '../lib/useStudyTimer';
import { useProfile } from '../lib/settings';
import { usePlan } from '../lib/premium';
import { PremiumLock } from '../ui/PremiumLock';
import { QuizRunner, type QuizResult } from '../ui/QuizRunner';
import { PeekScene } from '../ui/PeekCat';
import { useCatBreed } from '../ui/CatBreedPicker';
import { Button, Empty, Spinner, useToast } from '../ui/kit';
import { t, tn } from '../lib/i18n';

/**
 * Practice sessions outside a lesson: unit practice/reinforcement, spaced reviews,
 * final review of weak points. Questions are drawn adaptively from stored content (offline).
 */
export function PracticePage({ review }: { review?: boolean }) {
  const { mode } = useParams();
  const [params] = useSearchParams();
  const { repo, study } = useApp();
  const nav = useNavigate();
  const unitId = params.get('unit');
  const trackId = params.get('track');
  const kind = review ? 'review_all' : (params.get('kind') ?? 'practice');
  // Revisão dos erros é do Premium (os erros continuam guardados para quando a pessoa assinar).
  const plan = usePlan();
  const locked = kind === 'mistakes' && !plan;

  const q = useQuery({
    queryKey: ['practice', mode, unitId, trackId, kind],
    gcTime: 0,
    enabled: !locked,
    queryFn: async () => {
      let pool: Question[] = [];
      let title = t('Prática');
      let unitIds: string[] = [];
      if (kind === 'mistakes') {
        const r = await study.mistakesQueue({ limit: 12 });
        return { pool: r.questions, title: t('Revisão dos erros'), concepts: await repo.getConceptStates(), goal: r.questions.length };
      }
      if (kind === 'review_all') {
        const r = await study.reviewQueue({ limit: 12 });
        return { pool: r.questions, title: t('Revisão espaçada'), concepts: await repo.getConceptStates(), goal: r.questions.length };
      }
      if (unitId) {
        unitIds = [unitId];
        const u = await repo.getUnit(unitId);
        const nome = u?.title ?? '';
        title = kind === 'reinforce' ? t('Reforço: {nome}', { nome }) : kind === 'review' ? t('Revisão: {nome}', { nome }) : t('Exercícios: {nome}', { nome });
      } else if (trackId) {
        const tree = await repo.getTrackTree(trackId);
        unitIds = tree?.units.map((u) => u.id) ?? [];
        title = kind === 'final_review' ? t('Revisão geral dos pontos fracos') : t('Prática: {nome}', { nome: tree?.track.title ?? '' });
      }
      const all = await repo.getQuestionsForUnits(unitIds);
      pool = reliableQuestions(kind === 'practice' ? withSelfCheck(all) : all.filter((x) => x.type !== 'essay'));
      const concepts = trackId ? await repo.getTrackConceptStates(trackId) : await repo.getConceptStates();
      // Reviews and reinforcement focus on the weakest concepts.
      if (kind !== 'practice') {
        const weakness = (x: Question) => (x.conceptIds.length ? x.conceptIds.reduce((s, c) => s + (1 - (concepts.get(c)?.mastery ?? 0)), 0) / x.conceptIds.length : 0.5);
        pool = [...pool].sort((a, b) => weakness(b) - weakness(a)).slice(0, Math.max(10, Math.ceil(pool.length * 0.6)));
      }
      return { pool, title, concepts, goal: Math.min(kind === 'final_review' ? 15 : 10, pool.length) };
    },
  });
  if (locked)
    return (
      <div className="mx-auto max-w-lg px-6 py-16">
        <PremiumLock title={t('A revisão dos erros é do Premium')} action={<Button variant="secondary" onClick={() => nav('/')}>{t('Voltar')}</Button>}>
          {t('As questões que você errou voltam depois de alguns dias, até você acertar. Seus erros continuam guardados.')}
        </PremiumLock>
      </div>
    );
  if (q.isLoading || !q.data) return <div className="p-8"><Spinner /></div>;
  return <Runner key={`${unitId}${trackId}${kind}`} data={q.data} trackId={trackId} kind={kind} planId={params.get('plan')} planItem={params.get('item')} />;
}

function Runner({ data, trackId, kind, planId, planItem }: { data: { pool: Question[]; title: string; concepts: Map<string, import('@sq/core').ConceptState>; goal: number }; trackId: string | null; kind: string; planId: string | null; planItem: string | null }) {
  const nav = useNavigate();
  const { repo, study } = useApp();
  const { profile } = useProfile();
  const qc = useQueryClient();
  const checkAchievements = useAchievementCheck();
  const toast = useToast();
  const breed = useCatBreed();
  const streak = useQuery({ queryKey: ['fire'], queryFn: async () => (await study.stats(1)).fire.count, staleTime: 60_000 }).data ?? 0;
  const timer = useStudyTimer(trackId, null, data.pool.length > 0);
  const [result, setResult] = useState<(QuizResult & { bonus: number }) | null>(null);
  const back = () => nav(trackId ? `/trilha/${trackId}` : '/');

  async function finish(r: QuizResult) {
    let bonus = 0;
    if (r.answered >= 3 && (kind === 'review' || kind === 'review_all' || kind === 'final_review' || kind === 'mistakes')) {
      await repo.addXp([{ id: newId('xp_'), amount: XP.reviewCompleted, reason: 'review_completed', refId: planItem ?? kind, createdAt: nowIso() }]);
      bonus += XP.reviewCompleted;
    }
    if (planId && planItem && r.answered > 0) {
      await repo.markPlanItemDone(planId, planItem.split('#')[0]!);
      if (planItem.includes('#')) await repo.markPlanItemDone(planId, planItem);
    }
    const goalXp = await study.checkDailyGoal(profile.dailyGoalMinutes);
    if (goalXp) toast(<span className="flex items-center gap-2"><Award className="size-4" /> {t('Meta diária cumprida! +{xp} XP', { xp: goalXp })}</span>, 'xp');
    setResult({ ...r, bonus: bonus + goalXp });
    await checkAchievements();
    void qc.invalidateQueries();
  }

  if (!data.pool.length)
    return (
      <div className="mx-auto max-w-lg px-6 py-16">
        <Empty
          icon={kind === 'review_all' ? <CheckCircle2 className="size-10 text-brand-400" /> : <RotateCcw className="size-10" />}
          title={kind === 'review_all' ? t('Nada para revisar agora') : kind === 'mistakes' ? t('Nenhum erro para refazer agora') : t('Ainda não há questões aqui')}
          action={<Button onClick={back}>{t('Voltar')}</Button>}
        >
          {kind === 'review_all'
            ? t('As revisões aparecem quando um conceito está perto de ser esquecido. Continue estudando suas trilhas!')
            : kind === 'mistakes'
            ? t('As questões que você errou voltam aqui depois de alguns dias, até você acertar.')
            : t('Esta parte do material ainda não tem exercícios. Estude as lições ou crie exercícios dentro delas.')}
        </Empty>
      </div>
    );

  if (result)
    return (
      <div className="sq-campo flex min-h-full flex-col justify-center px-4 py-10">
        <PeekScene streak={streak} breed={breed} mood={result.score >= 0.6 ? 'feliz' : 'calmo'} className="mx-auto max-w-[480px]"
          phrase={result.score >= 0.6 ? t('Você melhorou tanto. Meu plano está funcionando.') : t('Respira. A questão não morde. Eu talvez.')}>
          <h1 className="text-[32px] font-extrabold leading-[1.02] tracking-[-0.02em]">{data.title}</h1>
          <p className="mt-3 text-[16px] leading-relaxed text-ink-300">{t('Você acertou {pct}% ({correct} de {answered} de primeira).', { pct: Math.round(result.score * 100), correct: result.correct, answered: result.answered })}
            {result.wrongQuestionIds.length > 0 && <> {t('Os conceitos em que você errou voltarão em revisões próximas, com questões diferentes.')}</>}</p>
          <div className="mt-4 flex flex-wrap items-baseline gap-x-5 gap-y-1 font-titulo">
            <span className="text-[34px] font-extrabold leading-none tracking-[-0.02em] text-xp-400">+{result.xp + result.bonus} XP</span>
            {result.newlyProficient > 0 && <span className="text-[17px] font-bold text-brand-400">{tn(result.newlyProficient, '{n} conceito dominado', '{n} conceitos dominados')}</span>}
          </div>
          <Button size="lg" className="mt-6 w-full" onClick={back}>{t('Concluir')}</Button>
        </PeekScene>
      </div>
    );

  return (
    <QuizRunner
      pool={data.pool}
      concepts={data.concepts}
      goal={data.goal}
      context={kind.startsWith('review') || kind === 'final_review' || kind === 'mistakes' ? 'review' : 'lesson'}
      sessionId={timer.sessionId.current}
      onFinish={finish}
      header={<button aria-label={t('Sair')} onClick={back} className="text-ink-400 hover:text-ink-100"><X className="size-6" /></button>}
      tools={<ToolsDock titles={[data.title]} bodies={data.pool.map((q) => q.prompt)} lessonTitle={data.title} />}
    />
  );
}
