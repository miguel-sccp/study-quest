import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { ChevronLeft } from 'lucide-react';
import { fmtMin } from '@sq/core';
import { useApp } from '../lib/app';
import { useTrackView } from '../lib/queries';
import { useCatBreed } from '../ui/CatBreedPicker';
import { Spinner } from '../ui/kit';
import { TrackPath } from '../ui/TrackPath';
import { t, tn } from '../lib/i18n';

export function TrackPage() {
  const { id } = useParams();
  const q = useTrackView(id);
  const { study } = useApp();
  const breed = useCatBreed();
  const streak = useQuery({ queryKey: ['fire'], queryFn: async () => (await study.stats(1)).fire.count, staleTime: 60_000 }).data ?? 0;
  if (q.isLoading) return <div className="p-8"><Spinner /></div>;
  if (!q.data) return <div className="p-8 text-ink-400">{t('Trilha não encontrada.')}</div>;
  const { tree, units, statuses } = q.data;
  const total = tree.lessons.length;
  const done = tree.lessons.filter((l) => statuses.get(l.id) === 'completed').length;
  const needsContent = tree.lessons.filter((l) => l.status === 'needs_content').length;

  return (
    <div>
      <header className="sq-campo">
        <div className="mx-auto max-w-5xl px-4 pb-6 pt-5 sm:px-10 sm:pb-9 sm:pt-8">
          <Link to="/biblioteca" className="inline-flex items-center gap-1 text-[15px] text-white/85 hover:text-white hover:underline"><ChevronLeft className="size-4" /> {t('Biblioteca')}</Link>
          <h1 className="mt-3 text-[34px] font-extrabold leading-[1] tracking-[-0.025em] text-balance sm:text-[54px]">{tree.track.title}</h1>
          <p className="mt-3 text-[16px] text-white/85">{tn(units.length, '{n} unidade', '{n} unidades')}, {t('{done} de {total} etapas', { done, total })}, {t('{tempo} estimados', { tempo: fmtMin(tree.units.reduce((s, u) => s + u.estMinutes, 0)) })}</p>
          <div className="mt-4 h-2 max-w-md overflow-hidden rounded-full bg-white/25" role="progressbar" aria-label={t('{done} de {total} etapas', { done, total })} aria-valuenow={total ? Math.round((done / total) * 100) : 0} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-white" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
          </div>
          {needsContent > 0 && tree.track.materialId && (
            <p className="mt-4 max-w-xl text-[15px] text-white/85">{tn(needsContent, '{n} lição ainda tem só o texto do seu material. Abra e peça as explicações e os exercícios.', '{n} lições ainda têm só o texto do seu material. Abra e peça as explicações e os exercícios.')}</p>
          )}
          <Link to={`/trilha/${tree.track.id}/plano`} className="mt-4 inline-flex min-h-11 items-center font-titulo text-[17px] font-semibold underline decoration-2 underline-offset-4 hover:no-underline">{t('Plano e metas')}</Link>
        </div>
      </header>

      <div className="overflow-x-clip">
        <div className="mx-auto max-w-5xl"><TrackPath key={tree.track.id} view={q.data} streak={streak} breed={breed} /></div>
      </div>
    </div>
  );
}
