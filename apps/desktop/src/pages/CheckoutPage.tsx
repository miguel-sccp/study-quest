import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { CreditCard, Crown, FlaskConical, QrCode, Wallet } from 'lucide-react';
import { useSession } from '../lib/cloud';
import { claimFreePremium, usePremiumOffer, useRefreshPremium } from '../lib/premium';
import { BRAND_LABEL, brl, cardBrand, cardRequired, checkoutErrors, EMPTY_CHECKOUT, PLANS, SAMPLE_CHECKOUT, TEACHER_PLANS, type CheckoutForm, type PayMethod } from '../lib/checkout';
import { useQuery } from '@tanstack/react-query';
import { claimFreeTeacher, teacherOffer } from '../lib/teacherPlan';
import { cloudConfigured } from '../lib/cloud';
import { Button, Card, Field, Input, cx, useToast } from '../ui/kit';

/**
 * Checkout de TESTE do Premium. Mostra como vai ser a compra, mas não cobra nada.
 * Telefone, CPF e cartão ficam só no estado desta tela: não são salvos, registrados nem enviados.
 * Ao confirmar, os campos são apagados e o app só pede ao servidor o Premium da conta (claim_free_premium).
 * Quando a Kiwify for ligada (premium_config.free_enabled = false), os botões voltam a abrir o site de venda.
 */

const METHODS: { id: PayMethod; label: string; icon: typeof CreditCard }[] = [
  { id: 'credito', label: 'Cartão de crédito', icon: CreditCard },
  { id: 'debito', label: 'Cartão de débito', icon: CreditCard },
  { id: 'pix', label: 'Pix', icon: QrCode },
  { id: 'paypal', label: 'PayPal', icon: Wallet },
];

const date = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });

export function CheckoutPage() {
  const { session } = useSession();
  const [params] = useSearchParams();
  const teacher = params.get('plano') === 'professor';
  const premiumOffer = usePremiumOffer();
  const tOffer = useQuery({ queryKey: ['teacher-offer'], enabled: cloudConfigured && teacher, queryFn: teacherOffer });
  const offer = teacher ? tOffer : premiumOffer;
  const plans: Record<string, { label: string; price: number }> = teacher ? TEACHER_PLANS : PLANS;
  const planName = teacher ? 'plano Professor' : 'Premium';
  const refresh = useRefreshPremium();
  const toast = useToast();
  const nav = useNavigate();
  const [plan, setPlan] = useState<string>('mensal');
  const [form, setForm] = useState<CheckoutForm>(EMPTY_CHECKOUT);
  const [tried, setTried] = useState(false);
  const errors = checkoutErrors(form);
  const set = (k: keyof CheckoutForm) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const pay = useMutation({
    mutationFn: () => (teacher ? claimFreeTeacher() : claimFreePremium()),
    onSuccess: async (r) => {
      await refresh();
      toast(`${teacher ? 'Plano Professor ativado' : 'Premium ativado'} até ${date(r.until)}. Nada foi cobrado.`);
      nav(teacher ? '/turmas' : '/premium');
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.keys(errors).length) return;
    setForm(EMPTY_CHECKOUT); // apaga telefone, CPF e cartão antes de qualquer chamada ao servidor
    pay.mutate();
  };

  if (offer.data && !offer.data.free) {
    return (
      <div className="mx-auto max-w-xl px-4 py-8">
        <Card className="p-6 text-sm text-ink-300">O checkout de teste está desligado. <Link to="/premium" className="text-brand-400 underline">Voltar ao Premium</Link></Card>
      </div>
    );
  }

  const err = (k: keyof CheckoutForm) => (tried ? errors[k] : undefined);
  const brand = cardBrand(form.cardNumber);
  const days = offer.data?.days ?? 30;

  return (
    <div className="mx-auto max-w-xl space-y-5 px-4 py-6 sm:py-8">
      <div className="flex items-start gap-3 rounded-2xl border border-xp-500/50 bg-xp-500/10 p-4 text-sm" role="note">
        <FlaskConical className="mt-0.5 size-5 shrink-0 text-xp-500" />
        <div>
          <div className="font-semibold">Modo de teste: nada é cobrado</div>
          <p className="text-ink-300">
            Não use dados reais. Telefone, CPF e cartão não são salvos nem enviados: servem só para testar a tela e são apagados ao confirmar.
            Você ganha {days} dias de {planName} de graça.
          </p>
          <button type="button" className="mt-2 text-brand-400 underline" onClick={() => setForm((f) => ({ ...f, ...SAMPLE_CHECKOUT }))}>Preencher com dados de exemplo</button>
        </div>
      </div>

      <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><Crown className="size-6 text-xp-500" /> Assinar {teacher ? "Professor" : "Premium"}</h1>

      {!session ? (
        <Card className="p-5 text-sm text-ink-300">
          Para assinar, <Link to="/turmas" className="text-brand-400 underline">entre ou crie sua conta em Turmas</Link>.
        </Card>
      ) : (
        <form className="space-y-5" onSubmit={submit} noValidate autoComplete="off">
          <Field label="Plano" group>
            <div className="grid grid-cols-2 gap-2">
              {Object.keys(plans).map((k) => (
                <button key={k} type="button" onClick={() => setPlan(k)} aria-pressed={plan === k}
                  className={cx('rounded-xl border px-4 py-3 text-left', plan === k ? 'border-brand-500 bg-brand-500/10' : 'border-ink-700 hover:bg-ink-800')}>
                  <div className="text-sm font-semibold">{plans[k]!.label}</div>
                  <div className="text-xs text-ink-400">{brl(plans[k]!.price)}{k === 'mensal' ? ' por mês' : ' por ano'}</div>
                </button>
              ))}
            </div>
          </Field>

          <Card className="space-y-4 p-5">
            <Field label="E-mail"><Input value={session.user.email ?? ''} readOnly /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Telefone" hint={err('phone')}><Input inputMode="tel" placeholder="(11) 91234-5678" value={form.phone} onChange={set('phone')} autoComplete="off" /></Field>
              <Field label="CPF" hint={err('cpf')}><Input inputMode="numeric" placeholder="000.000.000-00" value={form.cpf} onChange={set('cpf')} autoComplete="off" /></Field>
            </div>
          </Card>

          <Field label="Forma de pagamento" group>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {METHODS.map((m) => (
                <button key={m.id} type="button" onClick={() => setForm((f) => ({ ...f, method: m.id }))} aria-pressed={form.method === m.id}
                  className={cx('flex flex-col items-center gap-1 rounded-xl border px-2 py-3 text-xs font-medium', form.method === m.id ? 'border-brand-500 bg-brand-500/10' : 'border-ink-700 hover:bg-ink-800')}>
                  <m.icon className="size-5" />{m.label}
                </button>
              ))}
            </div>
          </Field>

          {cardRequired(form.method) ? (
            <Card className="space-y-4 p-5">
              <Field label="Número do cartão" hint={err('cardNumber')}>
                <div className="relative">
                  <Input inputMode="numeric" placeholder="0000 0000 0000 0000" value={form.cardNumber} onChange={set('cardNumber')} autoComplete="off" className="pr-36" />
                  {brand && <span aria-live="polite" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-md bg-brand-500/15 px-2 py-0.5 text-xs font-semibold text-brand-400">{BRAND_LABEL[brand]}</span>}
                </div>
              </Field>
              <Field label="Nome no cartão" hint={err('cardName')}><Input value={form.cardName} onChange={set('cardName')} autoComplete="off" /></Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Validade" hint={err('cardExpiry')}><Input placeholder="MM/AA" value={form.cardExpiry} onChange={set('cardExpiry')} autoComplete="off" /></Field>
                <Field label="CVV" hint={err('cardCvv')}><Input inputMode="numeric" type="password" maxLength={4} value={form.cardCvv} onChange={set('cardCvv')} autoComplete="off" /></Field>
              </div>
            </Card>
          ) : (
            <Card className="p-5 text-sm text-ink-300">
              {form.method === 'pix' ? 'No modo de teste, o Pix é aprovado na hora, sem QR code.' : 'No modo de teste, o PayPal é aprovado na hora, sem sair do app.'}
            </Card>
          )}

          <Button type="submit" size="lg" className="w-full" loading={pay.isPending}>
            Pagar {brl((plans[plan] ?? plans.mensal!).price)} (teste, nada é cobrado)
          </Button>
        </form>
      )}
    </div>
  );
}
