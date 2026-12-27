import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { BarChart3 } from 'lucide-react';
import { ENEM_AREAS } from '@sq/core';
import { useApp } from '../lib/app';
import { computeMonthlyReport } from '../lib/monthlyReport';
import { usePlan } from '../lib/premium';
import { PremiumLock } from '../ui/PremiumLock';
import { Button, Card, Empty, Progress, Spinner } from '../ui/kit';
import { t, tn } from '../lib/i18n';

const pct = (v: number) => `${Math.round(v * 100)}%`;

export function MonthlyReportPage() {
  const { repo } = useApp();
  // Relatório do mês é do Premium. Os dados continuam no aparelho (e o professor da turma segue recebendo os números).
  const premium = !!usePlan();
  const q = useQuery({ queryKey: ['monthly-report'], queryFn: () => computeMonthlyReport(repo), enabled: premium });
  if (!premium)
    return (
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
        <header>
          <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{t('Relatório do mês')}</h1>
          <p className="mt-2 max-w-2xl text-[16px] leading-relaxed text-ink-400">{t('As matérias em que você mais errou no mês, para saber o que revisar.')}</p>
        </header>
        <PremiumLock title={t('O relatório do mês é do Premium')}>
          {t('Veja a matéria em que você mais errou, o acerto de cada uma e a comparação com o mês passado. Seu progresso continua guardado.')}
        </PremiumLock>
      </div>
    );
  if (q.isLoading || !q.data) return <div className="p-8"><Spinner /></div>;
  const r = q.data;
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      <header>
        <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{t('Relatório do mês')}</h1>
        <p className="mt-2 max-w-2xl text-[16px] leading-relaxed text-ink-400">{t('{mes}: as matérias em que você mais errou, para saber o que revisar.', { mes: r.label.charAt(0).toUpperCase() + r.label.slice(1) })}</p>
      </header>
      {r.answered === 0 && r.enem.mocks === 0 ? (
        <Empty icon={<BarChart3 className="size-8" />} title={t('Ainda não há respostas neste mês')} action={<Link to="/"><Button>{t('Estudar agora')}</Button></Link>}>
          {t('Responda questões das suas trilhas e o relatório aparece aqui.')}
        </Empty>
      ) : (
        <>
          {r.answered > 0 && <Card className="space-y-2">
            {r.mostWrong ? (
              <>
                <div className="text-[13px] text-ink-400">{t('Matéria em que você mais errou')}</div>
                <div className="text-3xl font-bold tracking-tight">{r.mostWrong.subject}</div>
                <p className="text-sm text-ink-300">{tn(r.mostWrong.wrong, '{n} erro em {respostas} respostas ({pct} de acerto).', '{n} erros em {respostas} respostas ({pct} de acerto).', { respostas: r.mostWrong.answered, pct: pct(r.mostWrong.accuracy) })}</p>
              </>
            ) : (
              <div className="text-xl font-semibold">{t('Nenhum erro este mês. Mandou bem!')}</div>
            )}
            <p className="text-sm text-ink-400">
              {t('No mês: {respostas} respostas, {pct} de acerto.', { respostas: r.answered, pct: pct((r.answered - r.wrong) / r.answered) })}
              {r.previous.accuracy != null && (r.previous.mostWrong
                ? ' ' + t('No mês passado, {pct}, e a matéria com mais erros foi {materia}.', { pct: pct(r.previous.accuracy), materia: r.previous.mostWrong })
                : ' ' + t('No mês passado, {pct}.', { pct: pct(r.previous.accuracy) }))}
            </p>
            {r.mostWrong && <Link to="/praticar/erros?kind=mistakes"><Button size="sm" variant="secondary">{t('Refazer os erros')}</Button></Link>}
          </Card>}
          {r.subjects.length > 0 && <Card className="space-y-3">
            {r.subjects.map((s) => (
              <div key={s.subject}>
                <div className="flex justify-between text-sm"><span>{s.subject}</span><span className="tabular-nums text-ink-300">{tn(s.wrong, '{n} erro · {pct} de acerto', '{n} erros · {pct} de acerto', { pct: pct(s.accuracy) })}</span></div>
                <Progress value={s.accuracy} className="mt-1" color={s.accuracy < 0.6 ? 'danger' : 'brand'} />
              </div>
            ))}
          </Card>}
          {r.enem.mocks > 0 && (
            <Card className="space-y-3">
              <div>
                <div className="font-semibold">{t('Simulados ENEM')}</div>
                <p className="text-sm text-ink-400">{tn(r.enem.mocks, '{n} simulado no mês: {certas} de {total} certas.', '{n} simulados no mês: {certas} de {total} certas.', { certas: r.enem.right, total: r.enem.answered })}</p>
              </div>
              {r.enem.areas.map((a) => (
                <div key={a.area}>
                  <div className="flex justify-between text-sm"><span>{t(ENEM_AREAS.find((x) => x.id === a.area)!.label)}</span><span className="tabular-nums text-ink-300">{t('{certas} de {total}', { certas: a.right, total: a.answered })}</span></div>
                  <Progress value={a.right / a.answered} className="mt-1" color={a.right / a.answered < 0.6 ? 'danger' : 'brand'} />
                </div>
              ))}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
