import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Crown } from 'lucide-react';
import { cloudConfigured, useSession } from '../lib/cloud';
import { claimFreePremium, openSaleSite, usePremiumOffer, useRefreshPremium } from '../lib/premium';
import { claimFreeTeacher, teacherOffer } from '../lib/teacherPlan';
import { Button, Card, useToast } from '../ui/kit';
import { fmtDate, t, useLang } from '../lib/i18n';

/**
 * Página de assinar. O app nunca pede telefone, CPF nem cartão: a compra é feita no site, na Kiwify.
 * Só quando o Premium grátis está ligado (premium_config.free_enabled = true) aparece o botão que ativa sem pagar.
 */
const date = (iso: string) => fmtDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });

export function CheckoutPage() {
  useLang();
  const { session } = useSession();
  const [params] = useSearchParams();
  const teacher = params.get('plano') === 'professor';
  const premiumOffer = usePremiumOffer();
  const tOffer = useQuery({ queryKey: ['teacher-offer'], enabled: cloudConfigured && teacher, queryFn: teacherOffer });
  const offer = teacher ? tOffer : premiumOffer;
  const refresh = useRefreshPremium();
  const toast = useToast();
  const nav = useNavigate();

  const claim = useMutation({
    mutationFn: () => (teacher ? claimFreeTeacher() : claimFreePremium()),
    onSuccess: async (r) => {
      await refresh();
      toast(teacher ? t('Plano Professor ativado até {data}. Nada foi cobrado.', { data: date(r.until) }) : t('Premium ativado até {data}. Nada foi cobrado.', { data: date(r.until) }));
      nav(teacher ? '/turmas' : '/premium');
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  });

  const free = offer.data?.free === true;
  const days = offer.data?.days ?? 30;

  return (
    <div className="mx-auto max-w-xl space-y-5 px-4 py-8">
      <h1 className="flex items-center gap-2 text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]"><Crown className="size-6 text-xp-500" /> {teacher ? t('Assinar Professor') : t('Assinar Premium')}</h1>
      <Card className="space-y-4 p-6 text-sm text-ink-300">
        {!free ? (
          <>
            <p>{t('A assinatura agora é feita no site, com o mesmo e-mail da sua conta.')}</p>
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={() => void openSaleSite()}><Crown className="size-4" /> {t('Assinar no site')}</Button>
              <Link to="/premium" className="text-brand-400 underline">{t('Voltar ao Premium')}</Link>
            </div>
          </>
        ) : !session ? (
          <p>{t('Para assinar,')} <Link to="/turmas" className="text-brand-400 underline">{t('entre ou crie sua conta em Turmas')}</Link>.</p>
        ) : (
          <>
            <p>{teacher ? t('Você ganha {n} dias de plano Professor de graça.', { n: days }) : t('Você ganha {n} dias de Premium de graça.', { n: days })}</p>
            <Button loading={claim.isPending} onClick={() => claim.mutate()}>{t('Ativar')}</Button>
          </>
        )}
      </Card>
    </div>
  );
}
