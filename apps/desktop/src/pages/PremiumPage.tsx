import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Crown, Infinity as InfinityIcon, Lock, TrendingDown, TrendingUp } from 'lucide-react';
import { useApp } from '../lib/app';
import { computeInsights, type Insights } from '../lib/insights';
import { DAILY_LIMIT, openPremiumSite, planLabel, usePlan, usePremium } from '../lib/premium';
import { useSession } from '../lib/cloud';
import { Badge, Button, Card, Progress, Spinner, cx } from '../ui/kit';
import { PRICES, perMonth, priceLabel } from '../lib/prices';
import { fmtDate, t, tk, useLang } from '../lib/i18n';

/** As 3 que decidem ficam grandes; as outras, numa lista que abre em "ver tudo". */
const MAIN = [
  { title: tk('Redação ENEM ilimitada'), text: tk('Nota de 0 a 1000 nas 5 competências e o que melhorar. No grátis, 1 por semana.') },
  { title: tk('Simulado completo'), text: tk('Todas as questões de provas reais das áreas escolhidas, até 45 por área, como no ENEM.') },
  { title: tk('Revisão dos erros'), text: tk('As questões que você errou voltam depois de alguns dias, até você acertar.') },
];
const REST = [
  { title: tk('IA do Study Quest até {premium} vezes por dia'), text: tk('No grátis são {free}. Gere trilhas inteiras e tire dúvidas com o tutor à vontade.') },
  { title: tk('Simulados ENEM ilimitados'), text: tk('Questões inéditas de A a E nas 4 áreas, com correção comentada. No grátis, 1 por semana.') },
  { title: tk('Estatísticas avançadas'), text: tk('Sua matéria mais fraca, acerto por trilha, tempo por dia e o que precisa revisar.') },
  { title: tk('Relatório do mês'), text: tk('A matéria em que você mais errou no mês e a comparação com o mês passado.') },
  { title: tk('Sua própria IA, sem limite'), text: tk('Use sua chave do Groq ou o Ollama e o LM Studio no computador.') },
  { title: tk('Ouvir a lição'), text: tk('O app lê a lição em voz alta, até sem internet.') },
  { title: tk('Cor do app'), text: tk('Escolha entre verde, azul, roxo, laranja e rosa.') },
  { title: tk('Avatares e molduras'), text: tk('Dragão, unicórnio, robô, astronauta e mais, com moldura dourada ou explosiva no seu perfil.') },
];

// Exemplo mostrado borrado atrás do cadeado (quem não é Premium não vê os próprios números).
const SAMPLE: Insights = {
  days: Array.from({ length: 30 }, (_, i) => ({ date: `2026-01-${String(i + 1).padStart(2, '0')}`, minutes: [0, 25, 40, 30, 0, 55, 20][i % 7]! })),
  totalMinutes: 730, activeDays: 22, bestWeekday: 'sexta',
  tracks: [
    { trackId: 'a', title: 'Física: cinemática', answered: 48, correct: 26, accuracy: 0.54 },
    { trackId: 'b', title: 'Química orgânica', answered: 35, correct: 25, accuracy: 0.71 },
    { trackId: 'c', title: 'História do Brasil', answered: 60, correct: 53, accuracy: 0.88 },
  ],
  weakest: { trackId: 'a', title: 'Física: cinemática', answered: 48, correct: 26, accuracy: 0.54 },
  answered: 143, accuracy: 0.73, accuracyTrend: 6,
  concepts: { mastered: 18, learning: 9, weak: 5, due: 7 },
};

const date = (iso: string) => fmtDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });
const pct = (v: number) => `${Math.round(v * 100)}%`;

export function PremiumPage() {
  useLang();
  const { repo } = useApp();
  const { session } = useSession();
  const premium = usePremium();
  const plan = usePlan();
  const insights = useQuery({ queryKey: ['insights'], queryFn: () => computeInsights(repo) });

  return (
    <div>
      <header className="sq-campo">
        <div className="mx-auto max-w-4xl px-4 py-9 sm:px-8 sm:py-14">
          {plan ? (
            <>
              <h1 className="text-[40px] font-extrabold leading-none tracking-[-0.025em] sm:text-[56px]">{t('Você é {plano}', { plano: planLabel(plan) })}</h1>
              {premium.data?.until && <p className="mt-3 text-[16px] text-white/85">{t('Vale até {data}. Obrigado por apoiar o Study Quest!', { data: date(premium.data.until) })}</p>}
            </>
          ) : (
            <>
              <h1 className="text-[40px] font-extrabold leading-none tracking-[-0.025em] sm:text-[60px]">{t('Torne-se Premium')}</h1>
              <p className="mt-4 max-w-xl font-titulo text-[19px] font-medium leading-snug text-white/90">{t('Redação corrigida sem limite, simulado do tamanho do ENEM e seus erros de volta até você acertar.')}</p>
              <p className="mt-2 text-[16px] text-white/85">{t('A partir de {preco} por mês no plano anual.', { preco: priceLabel(perMonth(PRICES.premium.year ?? PRICES.premium.month * 12)) })}</p>
              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
                <button type="button" onClick={() => void openPremiumSite()} className="inline-flex h-[54px] items-center rounded-[10px] bg-white px-7 font-titulo text-[19px] font-bold hover:bg-white/90" style={{ color: '#0b4a2e' }}>
                  {t('Assinar Premium')}
                </button>
                <Link to="/configuracoes#premium" className="font-titulo text-[17px] font-semibold underline decoration-2 underline-offset-4 hover:no-underline">{t('Tenho um código')}</Link>
              </div>
              {!session && <p className="mt-4 text-[14px] text-white/85">{t('Antes de assinar, crie sua conta em Turmas e use o mesmo e-mail na compra.')}</p>}
            </>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-12 px-4 py-10 sm:px-8">
      <section>
        <ul className="divide-y divide-ink-700 border-y border-ink-700">
          {MAIN.map((b) => (
            <li key={b.title} className="grid gap-x-8 gap-y-1 py-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:items-baseline">
              <h2 className="text-[24px] font-extrabold leading-tight tracking-[-0.015em]">{t(b.title)}</h2>
              <p className="text-[16px] leading-relaxed text-ink-300">{t(b.text)}</p>
            </li>
          ))}
        </ul>
        <details className="group mt-4">
          <summary className="cursor-pointer font-titulo text-[17px] font-bold text-brand-400 hover:underline">{t('Ver tudo que vem no Premium')}</summary>
          <ul className="mt-4 grid gap-x-10 gap-y-5 sm:grid-cols-2">
            {REST.map((b) => (
              <li key={b.title}>
                <div className="font-titulo text-[17px] font-bold">{t(b.title, { premium: plan === 'professor' ? DAILY_LIMIT.professor : DAILY_LIMIT.premium })}</div>
                <p className="mt-0.5 text-[15px] text-ink-400">{t(b.text, { free: DAILY_LIMIT.free })}</p>
              </li>
            ))}
          </ul>
        </details>
      </section>

      <section>
        <div className="mb-3 flex items-center gap-2">
          <h2 className="text-xl font-bold tracking-tight">{t('Suas estatísticas')}</h2>
          {!plan && <Badge tone="xp"><Lock className="mr-1 inline size-3" />Premium</Badge>}
        </div>
        {plan && !insights.data ? <Spinner /> : (
          <div className="relative">
            <div className={cx(!plan && 'pointer-events-none select-none blur-[6px]')} aria-hidden={!plan}>
              <InsightsView d={plan ? insights.data! : SAMPLE} />
            </div>
            {!plan && (
              <div className="absolute inset-0 grid place-items-center p-4">
                <Card className="max-w-sm p-5 text-center shadow-xl">
                  <Lock className="mx-auto size-6 text-xp-500" />
                  <div className="mt-2 font-semibold">{t('Veja onde você mais erra')}</div>
                  <p className="mt-1 text-sm text-ink-400">{t('As estatísticas avançadas são do Premium. Elas usam só os dados deste aparelho.')}</p>
                  <Button className="mt-4" onClick={() => void openPremiumSite()}><Crown className="size-4" /> {t('Torne-se Premium')}</Button>
                </Card>
              </div>
            )}
          </div>
        )}
      </section>
      </div>
    </div>
  );
}

function InsightsView({ d }: { d: Insights }) {
  const max = Math.max(30, ...d.days.map((x) => x.minutes));
  const empty = d.answered === 0 && d.totalMinutes === 0;
  if (empty) return <Card className="p-6 text-sm text-ink-400">{t('Estude algumas lições e responda perguntas: suas estatísticas aparecem aqui.')}</Card>;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label={t('Estudo em 30 dias')} value={t('{h}h {min}min', { h: Math.floor(d.totalMinutes / 60), min: d.totalMinutes % 60 })} />
        <Stat label={t('Dias com estudo')} value={t('{n} de 30', { n: d.activeDays })} />
        <Stat label={t('Acerto geral')} value={d.accuracy == null ? '–' : pct(d.accuracy)} extra={d.accuracyTrend == null ? null : <Trend v={d.accuracyTrend} />} />
        <Stat label={t('Para revisar hoje')} value={String(d.concepts.due)} />
      </div>

      {d.weakest && (
        <Card className="flex flex-wrap items-center gap-3 border-danger-500/40 p-4">
          <TrendingDown className="size-5 text-danger-400" />
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{t('Ponto fraco: {trilha}', { trilha: d.weakest.title })}</div>
            <div className="text-sm text-ink-400">{t('Você acerta {pct} das perguntas ({certas} de {total}). Comece a revisão por aqui.', { pct: pct(d.weakest.accuracy), certas: d.weakest.correct, total: d.weakest.answered })}</div>
          </div>
          <Link to={`/trilha/${d.weakest.trackId}`} className="text-sm font-medium text-brand-400 underline">{t('Abrir trilha')}</Link>
        </Card>
      )}

      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div className="font-semibold">{t('Minutos por dia')}</div>
          {d.bestWeekday && <div className="text-xs text-ink-400">{t('Você rende mais na {dia}', { dia: t(d.bestWeekday) })}</div>}
        </div>
        <div className="flex h-32 items-end gap-[3px]" role="img" aria-label={t('Minutos estudados em cada um dos últimos 30 dias')}>
          {d.days.map((x) => (
            <div key={x.date} title={t('{data}: {n} min', { data: fmtDate(x.date, { day: '2-digit', month: '2-digit', year: 'numeric' }), n: x.minutes })} className={cx('flex-1 rounded-t-sm', x.minutes ? 'bg-brand-500' : 'bg-ink-700')} style={{ height: `${Math.max(3, (x.minutes / max) * 100)}%` }} />
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-ink-400"><span>{t('há 30 dias')}</span><span>{t('hoje')}</span></div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4">
          <div className="mb-3 font-semibold">{t('Acerto por trilha')}</div>
          {d.tracks.length ? (
            <ul className="space-y-3">
              {d.tracks.slice(0, 8).map((tr) => (
                <li key={tr.trackId}>
                  <div className="flex justify-between gap-3 text-sm"><span className="truncate">{tr.title}</span><span className="shrink-0 tabular-nums text-ink-300">{pct(tr.accuracy)} · {tr.answered}</span></div>
                  <Progress value={tr.accuracy} className="mt-1" color={tr.accuracy < 0.6 ? 'danger' : tr.accuracy < 0.8 ? 'xp' : 'brand'} />
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-ink-400">{t('Responda perguntas para ver o acerto.')}</p>}
        </Card>
        <Card className="p-4">
          <div className="mb-3 font-semibold">{t('Conceitos')}</div>
          <ConceptBars c={d.concepts} />
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value, extra }: { label: string; value: string; extra?: React.ReactNode }) {
  return (
    <Card className="p-4">
      <div className="text-xs text-ink-400">{label}</div>
      <div className="mt-1 flex items-baseline gap-2 text-2xl font-bold tabular-nums tracking-tight">{value}{extra}</div>
    </Card>
  );
}

function Trend({ v }: { v: number }) {
  if (v === 0) return <span className="text-xs font-medium text-ink-400">{t('estável')}</span>;
  const up = v > 0;
  return (
    <span className={cx('inline-flex items-center gap-0.5 text-xs font-semibold', up ? 'text-brand-500' : 'text-danger-400')} title={t('Comparado com a semana anterior')}>
      {up ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}{t('{v} pts', { v: `${up ? '+' : ''}${v}` })}
    </span>
  );
}

function ConceptBars({ c }: { c: Insights['concepts'] }) {
  const total = c.mastered + c.learning + c.weak;
  if (!total) return <p className="text-sm text-ink-400">{t('Os conceitos aparecem conforme você estuda.')}</p>;
  const rows = [
    { label: t('Dominados'), n: c.mastered, color: 'brand' as const },
    { label: t('Aprendendo'), n: c.learning, color: 'xp' as const },
    { label: t('Fracos'), n: c.weak, color: 'danger' as const },
  ];
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex justify-between text-sm"><span>{r.label}</span><span className="tabular-nums text-ink-300">{r.n}</span></div>
          <Progress value={r.n / total} className="mt-1" color={r.color} />
        </li>
      ))}
      <li className="flex items-center gap-1.5 pt-1 text-xs text-ink-400"><InfinityIcon className="size-3.5" /> {t('Dominado = 80% ou mais de chance de acertar.')}</li>
    </ul>
  );
}
