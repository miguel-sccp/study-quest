import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Copy, Crown, ExternalLink, Gift, RefreshCw, Share2, ShieldCheck } from 'lucide-react';
import { cloudConfigured, useSession } from '../lib/cloud';
import { DAILY_LIMIT, openPremiumSite, planLabel, redeemPremiumCode, usePremium, useRefreshPremium } from '../lib/premium';
import { useBuiltinUsageToday } from '../lib/builtin-ai';
import { canEnterFriendCode, enterFriendCode, getReferralStatus, referralShareText } from '../lib/referral';
import { useTitles } from '../lib/titles';
import { setMyPlan, STAFF_PLANS, type StaffPlan } from '../lib/staff';
import { Badge, Button, Card, Field, Input, SectionTitle, cx, useToast } from '../ui/kit';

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
                  {plan && premium.data?.until ? (premium.data.source === 'moderador' ? ' Plano de moderador, sem prazo.' : ` Vale até ${date(premium.data.until)}.`) : ''}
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
            <ModeratorPlanSwitch current={plan ?? 'gratis'} />
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); redeem.mutate(); }}>
              <Field label="Resgatar código" className="min-w-48 flex-1">
                <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Ex.: ABCD-EFGH-2345" autoCapitalize="characters" autoComplete="off" />
              </Field>
              <Button type="submit" variant="secondary" loading={redeem.isPending} disabled={!code.trim()}>Ativar</Button>
            </form>
            <ReferralCard userId={session.user.id} />
          </>
        )}
      </Card>
    </section>
  );
}

/** "Chame um amigo": meu código (copiar/compartilhar) e o campo para digitar o código de quem me convidou. */
function ReferralCard({ userId }: { userId: string }) {
  const toast = useToast();
  const [friend, setFriend] = useState('');
  const status = useQuery({ queryKey: ['referral', userId], queryFn: getReferralStatus, retry: false, staleTime: 60_000 });
  const submit = useMutation({
    mutationFn: () => enterFriendCode(friend),
    onSuccess: async () => {
      setFriend('');
      await status.refetch();
      toast('Código do amigo salvo. Bons estudos juntos!');
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  // Servidor ainda sem o "Chame um amigo" (ou sem internet): não mostra nada.
  if (!status.data?.code) return null;
  const s = status.data;
  const copy = async () => {
    await navigator.clipboard.writeText(s.code).catch(() => {});
    toast('Código copiado.');
  };
  const share = async () => {
    const text = referralShareText(s.code);
    if (navigator.share) await navigator.share({ text }).catch(() => {});
    else { await navigator.clipboard.writeText(text).catch(() => {}); toast('Convite copiado. Cole no WhatsApp ou onde preferir.'); }
  };

  return (
    <div className="space-y-3 rounded-xl border border-ink-700 px-4 py-3">
      <div className="flex items-center gap-2 font-medium"><Gift className="size-4 text-xp-500" /> Chame um amigo</div>
      <p className="text-sm text-ink-400">
        {s.rewardDays > 0 ? `Quando um amigo que usou seu código assinar o Premium, você ganha ${s.rewardDays} dias de Premium.` : 'Convide seus amigos para estudar com você.'}
        {s.invited > 0 && ` ${s.invited} ${s.invited === 1 ? 'amigo usou' : 'amigos usaram'} seu código${s.rewarded > 0 ? `, ${s.rewarded} já ${s.rewarded === 1 ? 'rendeu' : 'renderam'} Premium para você` : ''}.`}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-lg bg-ink-800 px-3 py-1.5 font-mono text-lg font-semibold tracking-widest">{s.code}</span>
        <Button size="sm" variant="secondary" onClick={() => void copy()}><Copy className="size-3.5" /> Copiar</Button>
        <Button size="sm" variant="secondary" onClick={() => void share()}><Share2 className="size-3.5" /> Compartilhar</Button>
      </div>
      {canEnterFriendCode(s) && (
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); submit.mutate(); }}>
          <Field label="Um amigo te convidou? Digite o código dele" className="min-w-48 flex-1">
            <Input value={friend} onChange={(e) => setFriend(e.target.value)} placeholder="Ex.: ABCD234" autoCapitalize="characters" autoComplete="off" maxLength={12} />
          </Field>
          <Button type="submit" variant="secondary" loading={submit.isPending} disabled={!friend.trim()}>Usar código</Button>
        </form>
      )}
    </div>
  );
}

/** Só para moderadores (e o dono): troca o próprio plano sem pagar. O servidor confere se a conta é moderadora. */
function ModeratorPlanSwitch({ current }: { current: StaffPlan }) {
  const titles = useTitles();
  const refresh = useRefreshPremium();
  const toast = useToast();
  const change = useMutation({
    mutationFn: (p: StaffPlan) => setMyPlan(p),
    onSuccess: async (p) => {
      await refresh();
      toast(`Seu plano agora é ${STAFF_PLANS.find((x) => x.id === p)?.label ?? p}.`);
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  if (!titles.data?.moderator) return null;
  return (
    <div className="rounded-xl border border-brand-500/30 bg-brand-500/5 px-4 py-3">
      <div className="flex items-center gap-2 text-sm font-medium"><ShieldCheck className="size-4 text-brand-400" /> Trocar meu plano (moderador)</div>
      <p className="mt-1 text-xs text-ink-400">Sem cobrança. A troca substitui o plano que a conta tem agora.</p>
      <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Plano da conta">
        {STAFF_PLANS.map((p) => (
          <Button
            key={p.id}
            size="sm"
            role="radio"
            aria-checked={current === p.id}
            variant={current === p.id ? 'primary' : 'secondary'}
            className={cx(current === p.id && 'pointer-events-none')}
            loading={change.isPending && change.variables === p.id}
            disabled={change.isPending}
            onClick={() => change.mutate(p.id)}
          >
            {p.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
