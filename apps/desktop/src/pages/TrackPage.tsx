import { Link, useNavigate, useParams } from 'react-router';
import { MathText } from '../ui/MathText';
import { Check, ChevronLeft, ChevronRight, Lock, Swords, CalendarRange } from 'lucide-react';
import { BOSS_READY_SCORE, fmtMin, masteryLabel, unitMastery, type Lesson, type LessonProgressStatus } from '@sq/core';
import { useTrackView } from '../lib/queries';
import { Button, Progress, Spinner, cx } from '../ui/kit';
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
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-10 sm:py-10">
      <Link to="/biblioteca" className="mb-5 inline-flex items-center gap-1 text-[14px] text-brand-400 hover:underline"><ChevronLeft className="size-4" /> {t('Biblioteca')}</Link>
      <header className="mb-10 flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0">
          <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{tree.track.title}</h1>
          <div className="mt-1 text-[15px] text-ink-400">{tn(units.length, '{n} unidade', '{n} unidades')} · {t('{done} de {total} etapas', { done, total })} · {t('{tempo} estimados', { tempo: fmtMin(tree.units.reduce((s, u) => s + u.estMinutes, 0)) })}</div>
          <div className="mt-4 flex max-w-md items-center gap-3">
            <Progress value={total ? done / total : 0} className="flex-1" />
            <span className="text-[13px] tabular-nums text-ink-400">{total ? Math.round((done / total) * 100) : 0}%</span>
          </div>
          {needsContent > 0 && tree.track.materialId && (
            <div className="mt-3 max-w-xl text-[13px] text-ink-400">{tn(needsContent, '{n} lição ainda mostra só o texto do material. Dentro da lição você pode gerar explicações e exercícios com IA.', '{n} lições ainda mostram só o texto do material. Dentro da lição você pode gerar explicações e exercícios com IA.')}</div>
          )}
        </div>
        <div className="flex gap-2">
          <Link to={`/trilha/${tree.track.id}/plano`}><Button variant="secondary"><CalendarRange className="size-4" /> {t('Plano e metas')}</Button></Link>
          {next && <Button onClick={() => nav(`/licao/${next.id}`)}>{done ? t('Continuar') : t('Começar')}</Button>}
        </div>
      </header>

      <div className="space-y-10">
        {units.map((uv, ui) => {
          const m = unitMastery(uv, concepts);
          const hasConcepts = uv.lessons.some((l) => l.conceptIds.length);
          const unitDone = uv.lessons.filter((l) => statuses.get(l.id) === 'completed').length;
          const unlocked = uv.lessons.some((l) => statuses.get(l.id) !== 'locked');
          return (
            <section key={uv.unit.id}>
              <div className="mb-3 flex items-end justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[13px] text-ink-400">{t('Unidade {n}', { n: ui + 1 })} · {hasConcepts ? t('domínio {nivel}', { nivel: t(masteryLabel(m)).toLowerCase() }) : t('{done} de {total}', { done: unitDone, total: uv.lessons.length })}</div>
                  <h2 className={cx('truncate text-[20px] font-semibold tracking-tight', !unlocked && 'text-ink-400')}><MathText>{uv.unit.title}</MathText></h2>
                </div>
                {unlocked && unitDone > 0 && (
                  <Link to={`/praticar/unidade?unit=${uv.unit.id}&track=${tree.track.id}&kind=practice`}>
                    <Button size="sm" variant="secondary">{t('Praticar unidade')}</Button>
                  </Link>
                )}
              </div>
              <ul className="divide-y divide-ink-700 overflow-hidden rounded-2xl bg-ink-850">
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
  const marker =
    status === 'completed' ? (
      <span className={cx('grid size-8 shrink-0 place-items-center rounded-full', boss ? 'bg-boss-500 text-white' : 'bg-brand-500 text-on-brand')}><Check className="size-4" strokeWidth={2.6} /></span>
    ) : status === 'locked' ? (
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink-800 text-ink-500"><Lock className="size-3.5" /></span>
    ) : (
      <span className={cx('grid size-8 shrink-0 place-items-center rounded-full border-2 text-[13px] font-semibold', boss ? 'border-boss-500 text-boss-400' : 'border-brand-500 text-brand-400')}>{boss ? <Swords className="size-4" /> : index}</span>
    );
  const body = (
    <div className={cx('flex items-center gap-4 px-4 py-3.5', status !== 'locked' && 'transition-colors hover:bg-ink-800', status === 'available' && 'bg-brand-500/[0.04]')}>
      {marker}
      <div className="min-w-0 flex-1">
        <div className={cx('truncate text-[15px] font-medium', status === 'locked' && 'text-ink-400')}><MathText>{lesson.title}</MathText></div>
        <div className="mt-0.5 text-[13px] text-ink-400">
          {t(KIND_LABEL[lesson.kind])} · {t('{n} min', { n: lesson.estMinutes })}
          {best !== undefined && best > 0 && <> · {t('melhor resultado {pct}%', { pct: Math.round(best * 100) })}</>}
          {boss && status === 'locked' && <> · {t('abre com as lições feitas e média de {pct}%', { pct: Math.round(BOSS_READY_SCORE * 100) })}</>}
          {lesson.status === 'needs_content' && !boss && <> · {lesson.origin === 'ai' ? t('a IA prepara ao abrir') : t('texto do material')}</>}
        </div>
      </div>
      {status === 'available' && <span className={cx('text-[14px] font-semibold', boss ? 'text-boss-400' : 'text-brand-400')}>{boss ? t('Enfrentar') : t('Começar')}</span>}
      {status !== 'locked' && <ChevronRight className="size-4 text-ink-500" />}
    </div>
  );
  if (status === 'locked') return <li title={t('Conclua as etapas anteriores com bom desempenho para desbloquear')}>{body}</li>;
  return <li><Link to={`/licao/${lesson.id}`} aria-label={lesson.title} className="block first:rounded-t-2xl">{body}</Link></li>;
}
