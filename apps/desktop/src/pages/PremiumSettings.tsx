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
import { fmtDate, t, tn, useLang } from '../lib/i18n';

const date = (iso: string) => fmtDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });

export function PremiumSettings() {
  useLang();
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
      toast(t('{plano} ativado até {data}.', { plano: planLabel(r.plan), data: date(r.until) }));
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
            {t('Para assinar ou ativar um código,')} <Link to="/turmas" className="text-brand-400 underline">{t('entre ou crie sua conta em Turmas')}</Link>.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <Crown className="size-5 text-xp-500" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 font-medium">
                  {t('Seu plano: {plano}', { plano: planLabel(plan) })}
                  {plan && <Badge tone="brand">{t('ativo')}</Badge>}
                  {premium.data?.expired && <Badge tone="danger">{t('venceu')}</Badge>}
                </div>
                <div className="text-xs text-ink-400">
                  {t('IA do Study Quest hoje: {usados} de {limite} pedidos.', { usados: usage.data ?? 0, limite: limit })}
                  {plan && premium.data?.until ? (premium.data.source === 'moderador' ? ' ' + t('Plano de moderador, sem prazo.') : ' ' + t('Vale até {data}.', { data: date(premium.data.until) })) : ''}
                  {premium.data?.expired && premium.data.until ? ' ' + t('Venceu em {data}.', { data: date(premium.data.until) }) : ''}
                </div>
              </div>
              <Button size="sm" variant="secondary" loading={premium.isFetching} onClick={() => void refresh()}><RefreshCw className="size-3.5" /> {t('Atualizar')}</Button>
            </div>
            {!plan && (
              <div className="rounded-xl border border-ink-700 bg-ink-850 px-4 py-3 text-sm text-ink-300">
                {t('O Premium aumenta a IA do Study Quest de {gratis} para {premium} pedidos por dia. Assine no site usando o', { gratis: DAILY_LIMIT.free, premium: DAILY_LIMIT.premium })}
                <b className="text-ink-100"> {t('mesmo e-mail desta conta')}</b> {t('({email}); depois toque em Atualizar.', { email: session.user.email ?? '' })}
                <div className="mt-3"><Button size="sm" onClick={() => void openPremiumSite()}><ExternalLink className="size-3.5" /> {t('Ver planos')}</Button></div>
              </div>
            )}
            <ModeratorPlanSwitch current={plan ?? 'gratis'} />
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); redeem.mutate(); }}>
              <Field label={t('Resgatar código')} className="min-w-48 flex-1">
                <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder={t('Ex.: ABCD-EFGH-2345')} autoCapitalize="characters" autoComplete="off" />
              </Field>
              <Button type="submit" variant="secondary" loading={redeem.isPending} disabled={!code.trim()}>{t('Ativar')}</Button>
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
      toast(t('Código do amigo salvo. Bons estudos juntos!'));
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  // Servidor ainda sem o "Chame um amigo" (ou sem internet): não mostra nada.
  if (!status.data?.code) return null;
  const s = status.data;
  const copy = async () => {
    await navigator.clipboard.writeText(s.code).catch(() => {});
    toast(t('Código copiado.'));
  };
  const share = async () => {
    const text = referralShareText(s.code);
    if (navigator.share) await navigator.share({ text }).catch(() => {});
    else { await navigator.clipboard.writeText(text).catch(() => {}); toast(t('Convite copiado. Cole no WhatsApp ou onde preferir.')); }
  };

  return (
    <div className="space-y-3 rounded-xl border border-ink-700 px-4 py-3">
      <div className="flex items-center gap-2 font-medium"><Gift className="size-4 text-xp-500" /> {t('Chame um amigo')}</div>
      <p className="text-sm text-ink-400">
        {s.rewardDays > 0 ? t('Quando um amigo que usou seu código assinar o Premium, você ganha {n} dias de Premium.', { n: s.rewardDays }) : t('Convide seus amigos para estudar com você.')}
        {s.invited > 0 && ' ' + tn(s.invited, '{n} amigo usou seu código', '{n} amigos usaram seu código') + (s.rewarded > 0 ? tn(s.rewarded, ', {n} já rendeu Premium para você', ', {n} já renderam Premium para você') : '') + '.'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-lg bg-ink-800 px-3 py-1.5 font-mono text-lg font-semibold tracking-widest">{s.code}</span>
        <Button size="sm" variant="secondary" onClick={() => void copy()}><Copy className="size-3.5" /> {t('Copiar')}</Button>
        <Button size="sm" variant="secondary" onClick={() => void share()}><Share2 className="size-3.5" /> {t('Compartilhar')}</Button>
      </div>
      {canEnterFriendCode(s) && (
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); submit.mutate(); }}>
          <Field label={t('Um amigo te convidou? Digite o código dele')} className="min-w-48 flex-1">
            <Input value={friend} onChange={(e) => setFriend(e.target.value)} placeholder={t('Ex.: ABCD234')} autoCapitalize="characters" autoComplete="off" maxLength={12} />
          </Field>
          <Button type="submit" variant="secondary" loading={submit.isPending} disabled={!friend.trim()}>{t('Usar código')}</Button>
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
      toast(t('Seu plano agora é {plano}.', { plano: t(STAFF_PLANS.find((x) => x.id === p)?.label ?? p) }));
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  });
  if (!titles.data?.moderator) return null;
  return (
    <div className="rounded-xl border border-brand-500/30 bg-brand-500/5 px-4 py-3">
      <div className="flex items-center gap-2 text-sm font-medium"><ShieldCheck className="size-4 text-brand-400" /> {t('Trocar meu plano (moderador)')}</div>
      <p className="mt-1 text-xs text-ink-400">{t('Sem cobrança. A troca substitui o plano que a conta tem agora.')}</p>
      <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label={t('Plano da conta')}>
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
            {t(p.label)}
          </Button>
        ))}
      </div>
    </div>
  );
}
