import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { BarChart3 } from 'lucide-react';
import { useApp } from '../lib/app';
import { computeMonthlyReport } from '../lib/monthlyReport';
import { usePlan } from '../lib/premium';
import { PremiumLock } from '../ui/PremiumLock';
import { Button, Card, Empty, Progress, Spinner } from '../ui/kit';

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
          <h1 className="text-2xl font-bold tracking-tight">Relatório do mês</h1>
          <p className="text-sm text-ink-400">As matérias em que você mais errou no mês, para saber o que revisar.</p>
        </header>
        <PremiumLock title="O relatório do mês é do Premium">
          Veja a matéria em que você mais errou, o acerto de cada uma e a comparação com o mês passado. Seu progresso continua guardado.
        </PremiumLock>
      </div>
    );
  if (q.isLoading || !q.data) return <div className="p-8"><Spinner /></div>;
  const r = q.data;
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Relatório do mês</h1>
        <p className="text-sm text-ink-400">{r.label.charAt(0).toUpperCase() + r.label.slice(1)}: as matérias em que você mais errou, para saber o que revisar.</p>
      </header>
      {r.answered === 0 ? (
        <Empty icon={<BarChart3 className="size-8" />} title="Ainda não há respostas neste mês" action={<Link to="/"><Button>Estudar agora</Button></Link>}>
          Responda questões das suas trilhas e o relatório aparece aqui.
        </Empty>
      ) : (
        <>
          <Card className="space-y-2">
            {r.mostWrong ? (
              <>
                <div className="text-[13px] text-ink-400">Matéria em que você mais errou</div>
                <div className="text-3xl font-bold tracking-tight">{r.mostWrong.subject}</div>
                <p className="text-sm text-ink-300">{r.mostWrong.wrong} {r.mostWrong.wrong === 1 ? 'erro' : 'erros'} em {r.mostWrong.answered} respostas ({pct(r.mostWrong.accuracy)} de acerto).</p>
              </>
            ) : (
              <div className="text-xl font-semibold">Nenhum erro este mês. Mandou bem!</div>
            )}
            <p className="text-sm text-ink-400">
              No mês: {r.answered} respostas, {pct((r.answered - r.wrong) / r.answered)} de acerto.
              {r.previous.accuracy != null && ` No mês passado, ${pct(r.previous.accuracy)}${r.previous.mostWrong ? `, e a matéria com mais erros foi ${r.previous.mostWrong}` : ''}.`}
            </p>
            {r.mostWrong && <Link to="/praticar/erros?kind=mistakes"><Button size="sm" variant="secondary">Refazer os erros</Button></Link>}
          </Card>
          <Card className="space-y-3">
            {r.subjects.map((s) => (
              <div key={s.subject}>
                <div className="flex justify-between text-sm"><span>{s.subject}</span><span className="tabular-nums text-ink-300">{s.wrong} {s.wrong === 1 ? 'erro' : 'erros'} · {pct(s.accuracy)} de acerto</span></div>
                <Progress value={s.accuracy} className="mt-1" color={s.accuracy < 0.6 ? 'danger' : 'brand'} />
              </div>
            ))}
          </Card>
        </>
      )}
    </div>
  );
}
