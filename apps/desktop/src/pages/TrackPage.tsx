import { Link, useNavigate, useParams } from 'react-router';
import { MathText } from '../ui/MathText';
import { ChevronLeft, ChevronRight, Lock, Swords } from 'lucide-react';
import { BOSS_READY_SCORE, fmtMin, masteryLabel, unitMastery, type Lesson, type LessonProgressStatus } from '@sq/core';
import { useTrackView } from '../lib/queries';
import { Button, Spinner, cx } from '../ui/kit';
import { Bubble } from '../ui/questions';
import { t, tk, tn } from '../lib/i18n';

export function TrackPage() {
  const { id } = useParams();
  const q = useTrackView(id);
  const nav = useNavigate();
  if (q.isLoading) return <div className="p-8"><Spinner /></div>;
  if (!q.data) return <div className="p-8 text-ink-400">{t('Trilha não encontrada.')}</div>;
  const { tree, units, statuses, progress, concepts } = q.data;
  const total = tree.lessons.length;
  const done = tree.lessons.filter((l) => statuses.get(l.id) === 'completed').length;
  const next = tree.lessons.find((l) => statuses.get(l.id) === 'available');
  const needsContent = tree.lessons.filter((l) => l.status === 'needs_content').length;

  return (
    <div>
      <header className="sq-campo">
        <div className="mx-auto max-w-4xl px-4 pb-8 pt-5 sm:px-10 sm:pb-12 sm:pt-8">
          <Link to="/biblioteca" className="inline-flex items-center gap-1 text-[15px] text-white/85 hover:text-white hover:underline"><ChevronLeft className="size-4" /> {t('Biblioteca')}</Link>
          <h1 className="mt-4 text-[38px] font-extrabold leading-[1] tracking-[-0.025em] text-balance sm:text-[54px]">{tree.track.title}</h1>
          <p className="mt-3 text-[16px] text-white/85">{tn(units.length, '{n} unidade', '{n} unidades')}, {t('{done} de {total} etapas', { done, total })}, {t('{tempo} estimados', { tempo: fmtMin(tree.units.reduce((s, u) => s + u.estMinutes, 0)) })}</p>
          <div className="mt-4 h-2 max-w-md overflow-hidden rounded-full bg-white/25" role="progressbar" aria-label={t('{done} de {total} etapas', { done, total })} aria-valuenow={total ? Math.round((done / total) * 100) : 0} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-white" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
          </div>
          {needsContent > 0 && tree.track.materialId && (
            <p className="mt-4 max-w-xl text-[15px] text-white/85">{tn(needsContent, '{n} lição ainda tem só o texto do seu material. Abra e peça as explicações e os exercícios.', '{n} lições ainda têm só o texto do seu material. Abra e peça as explicações e os exercícios.')}</p>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
            {next && <button type="button" onClick={() => nav(`/licao/${next.id}`)} className="inline-flex h-[52px] items-center rounded-[10px] bg-white px-8 font-titulo text-[19px] font-bold hover:bg-white/90" style={{ color: '#0b4a2e' }}>{done ? t('Continuar') : t('Começar')}</button>}
            <Link to={`/trilha/${tree.track.id}/plano`} className="font-titulo text-[17px] font-semibold underline decoration-2 underline-offset-4 hover:no-underline">{t('Plano e metas')}</Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-10 px-4 py-9 sm:px-10 sm:py-12">
        {units.map((uv, ui) => {
          const m = unitMastery(uv, concepts);
          const hasConcepts = uv.lessons.some((l) => l.conceptIds.length);
          const unitDone = uv.lessons.filter((l) => statuses.get(l.id) === 'completed').length;
          const unlocked = uv.lessons.some((l) => statuses.get(l.id) !== 'locked');
          return (
            <section key={uv.unit.id}>
              <div className="mb-3 flex items-end justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[15px] text-ink-400">{t('Unidade {n}', { n: ui + 1 })} · {hasConcepts ? t('domínio {nivel}', { nivel: t(masteryLabel(m)).toLowerCase() }) : t('{done} de {total}', { done: unitDone, total: uv.lessons.length })}</div>
                  <h2 className={cx('truncate text-[26px] font-extrabold tracking-[-0.015em]', !unlocked && 'text-ink-400')}><MathText>{uv.unit.title}</MathText></h2>
                </div>
                {unlocked && unitDone > 0 && (
                  <Link to={`/praticar/unidade?unit=${uv.unit.id}&track=${tree.track.id}&kind=practice`}>
                    <Button size="sm" variant="secondary">{t('Praticar unidade')}</Button>
                  </Link>
                )}
              </div>
              <ul className="divide-y divide-ink-700 border-y border-ink-700">
                {uv.lessons.map((l, li) => (
                  <LessonRow key={l.id} index={li + 1} lesson={l} status={statuses.get(l.id) ?? 'locked'} best={progress.get(l.id)?.bestScore} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

const KIND_LABEL: Record<Lesson['kind'], string> = { lesson: tk('Lição'), practice: tk('Prática'), review: tk('Revisão'), boss: tk('Desafio da unidade') };

function LessonRow({ index, lesson, status, best }: { index: number; lesson: Lesson; status: LessonProgressStatus; best?: number }) {
  const boss = lesson.kind === 'boss';
  // Bolinha do cartão-resposta: pintada quando a etapa foi feita, vazia com o número quando dá para fazer.
  const marker =
    status === 'locked' ? (
      <span className="grid size-[34px] shrink-0 place-items-center rounded-full border-2 border-ink-600 text-ink-500"><Lock className="size-3.5" /></span>
    ) : (
      <span className="sq-etapa shrink-0" data-feita={status === 'completed'}><Bubble>{status === 'completed' ? null : boss ? <Swords className="size-4" /> : index}</Bubble></span>
    );
  const body = (
    <div className={cx('flex items-center gap-4 px-1 py-4 sm:px-3', status !== 'locked' && 'transition-colors hover:bg-ink-850')}>
      {marker}
      <div className="min-w-0 flex-1">
        <div className={cx('truncate font-titulo text-[19px] font-bold', status === 'locked' && 'text-ink-400')}><MathText>{lesson.title}</MathText></div>
        <div className="mt-0.5 text-[14px] text-ink-400">
          {t(KIND_LABEL[lesson.kind])} · {t('{n} min', { n: lesson.estMinutes })}
          {best !== undefined && best > 0 && <> · {t('melhor resultado {pct}%', { pct: Math.round(best * 100) })}</>}
          {boss && status === 'locked' && <> · {t('abre com as lições feitas e média de {pct}%', { pct: Math.round(BOSS_READY_SCORE * 100) })}</>}
          {lesson.status === 'needs_content' && !boss && <> · {lesson.origin === 'ai' ? t('fica pronta quando você abrir') : t('texto do material')}</>}
        </div>
      </div>
      {status === 'available' && <span className={cx('font-titulo text-[17px] font-bold', boss ? 'text-boss-400' : 'text-brand-400')}>{boss ? t('Enfrentar') : t('Começar')}</span>}
      {status !== 'locked' && <ChevronRight className="size-4 text-ink-500" />}
    </div>
  );
  if (status === 'locked') return <li title={t('Conclua as etapas anteriores com bom desempenho para desbloquear')}>{body}</li>;
  return <li><Link to={`/licao/${lesson.id}`} aria-label={lesson.title} className="block">{body}</Link></li>;
}
