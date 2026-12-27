import { useState } from 'react';
import { fmtMin } from '@sq/core';
import { useProfile } from '../lib/settings';
import { nameProblem } from '../lib/names';
import { Button, Field, Input, cx } from '../ui/kit';
import { PeekScene } from '../ui/PeekCat';
import { t, tk } from '../lib/i18n';

/** Rótulos curtos dos dias (domingo = 0). Marcados com tk(): na tela, use t(d). */
export const WEEKDAYS = [tk('Dom'), tk('Seg'), tk('Ter'), tk('Qua'), tk('Qui'), tk('Sex'), tk('Sáb')];

export function Onboarding() {
  const { save } = useProfile();
  const [name, setName] = useState('');
  const [goal, setGoal] = useState(30);
  const [rest, setRest] = useState<number[]>([]);
  return (
    <div className="sq-campo min-h-full px-4 py-8 sm:px-10 sm:py-14">
      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,1fr)_460px] lg:items-center lg:gap-14">
        <div>
          <h1 className="text-[42px] font-extrabold leading-[0.98] tracking-[-0.025em] text-balance sm:text-[64px]">{t('Bem-vindo ao Study Quest')}</h1>
          <p className="mt-4 font-titulo text-[20px] font-medium leading-snug text-white/90">{t('Estude um pouco por dia. O gato cobra.')}</p>
        </div>
        <PeekScene streak={1} className="mx-auto min-w-0 max-w-[480px]" phrase={t('Estudar comigo é inevitável. Melhor aproveitar.')}>
        <div className="space-y-5">
          <Field label={t('Como você quer ser chamado?')}>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Seu nome ou apelido')} autoFocus maxLength={40} />
            {nameProblem(name) && <p className="mt-1 text-sm text-danger-400">{nameProblem(name)}</p>}
          </Field>
          <Field group label={t('Meta diária de estudo')} hint={t('Você pode mudar isso a qualquer momento. A sequência conta os dias em que a meta é cumprida.')}>
            <div className="flex flex-wrap gap-2">
              {[15, 30, 45, 60, 90, 120].map((m) => (
                <button key={m} type="button" onClick={() => setGoal(m)} className={cx('rounded-full border px-4 py-2 text-sm font-medium', goal === m ? 'border-brand-500 bg-brand-500 text-on-brand' : 'border-ink-600 text-ink-300 hover:bg-ink-800')}>
                  {fmtMin(m)}
                </button>
              ))}
            </div>
          </Field>
          <Field group label={t('Dias de descanso (opcional)')} hint={t('Dias marcados não quebram sua sequência.')}>
            <div className="flex gap-1.5">
              {WEEKDAYS.map((d, i) => (
                <button key={d} type="button" onClick={() => setRest((r) => (r.includes(i) ? r.filter((x) => x !== i) : [...r, i]))} className={cx('h-10 max-w-14 min-w-0 flex-1 rounded-lg border text-xs font-medium', rest.includes(i) ? 'border-ink-100 bg-ink-100 text-ink-900' : 'border-ink-600 text-ink-300 hover:bg-ink-800')}>
                  {t(d)}
                </button>
              ))}
            </div>
          </Field>
          <p className="rounded-xl bg-ink-800 px-4 py-3 text-xs leading-relaxed text-ink-300">
            {t('Seus dados ficam salvos')} <b>{t('somente neste computador')}</b>. {t('Nenhum material é enviado para a internet sem que você peça (por exemplo, ao gerar exercícios com uma IA que você mesmo configurar).')}
          </p>
          <Button size="lg" className="w-full" disabled={!!nameProblem(name)} onClick={() => save({ name: name.trim(), dailyGoalMinutes: goal, restWeekdays: rest, onboarded: true })}>
            {t('Começar')}
          </Button>
        </div>
        </PeekScene>
      </div>
    </div>
  );
}
