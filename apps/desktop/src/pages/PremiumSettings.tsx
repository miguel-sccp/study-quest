import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Crown, ExternalLink, RefreshCw } from 'lucide-react';
import { cloudConfigured, useSession } from '../lib/cloud';
import { DAILY_LIMIT, openPremiumSite, planLabel, redeemPremiumCode, usePremium, useRefreshPremium } from '../lib/premium';
import { useBuiltinUsageToday } from '../lib/builtin-ai';
import { Badge, Button, Card, Field, Input, SectionTitle, useToast } from '../ui/kit';

const date = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });

export function PremiumSettings() {
  const { session } = useSession();
  const premium = usePremium();
  const usage = useBuiltinUsageToday();
  const refresh = useRefreshPremium();
  const toast = useToast();
  const [code, setCode] = useState('');

  const redeem = useMutation({
    mutationFn: () => redeemPremiumCode(code),
    onSuccess: async (r) => {
      setCode('');
      await refresh();
      toast(`${planLabel(r.plan)} ativado até ${date(r.until)}.`);
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  });

  if (!cloudConfigured) return null;
  const plan = premium.data?.plan ?? null;
  const limit = DAILY_LIMIT[plan ?? 'free'];

  return (
    <section id="premium">
      <SectionTitle>Premium</SectionTitle>
      <Card className="space-y-4">
        {!session ? (
          <p className="text-sm text-ink-300">
            Para assinar ou ativar um código, <Link to="/turmas" className="text-brand-400 underline">entre ou crie sua conta em Turmas</Link>.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <Crown className="size-5 text-xp-500" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 font-medium">
                  Seu plano: {planLabel(plan)}
                  {plan && <Badge tone="brand">ativo</Badge>}
                  {premium.data?.expired && <Badge tone="danger">venceu</Badge>}
                </div>
                <div className="text-xs text-ink-400">
                  IA do Study Quest hoje: {usage.data ?? 0} de {limit} pedidos.
                  {plan && premium.data?.until ? ` Vale até ${date(premium.data.until)}.` : ''}
                  {premium.data?.expired && premium.data.until ? ` Venceu em ${date(premium.data.until)}.` : ''}
                </div>
              </div>
              <Button size="sm" variant="secondary" loading={premium.isFetching} onClick={() => void refresh()}><RefreshCw className="size-3.5" /> Atualizar</Button>
            </div>
            {!plan && (
              <div className="rounded-xl border border-ink-700 bg-ink-850 px-4 py-3 text-sm text-ink-300">
                O Premium aumenta a IA do Study Quest de {DAILY_LIMIT.free} para {DAILY_LIMIT.premium} pedidos por dia. Assine no site usando o
                <b className="text-ink-100"> mesmo e-mail desta conta</b> ({session.user.email}); depois toque em Atualizar.
                <div className="mt-3"><Button size="sm" onClick={() => void openPremiumSite()}><ExternalLink className="size-3.5" /> Ver planos</Button></div>
              </div>
            )}
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); redeem.mutate(); }}>
              <Field label="Resgatar código" className="min-w-48 flex-1">
                <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Ex.: ABCD-EFGH-2345" autoCapitalize="characters" autoComplete="off" />
              </Field>
              <Button type="submit" variant="secondary" loading={redeem.isPending} disabled={!code.trim()}>Ativar</Button>
            </form>
          </>
        )}
      </Card>
    </section>
  );
}
