import { useState } from 'react';
import { fmtMin } from '@sq/core';
import { useProfile } from '../lib/settings';
import { nameProblem } from '../lib/names';
import { Button, Field, Input, Logo, cx } from '../ui/kit';

export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function Onboarding() {
  const { save } = useProfile();
  const [name, setName] = useState('');
  const [goal, setGoal] = useState(30);
  const [rest, setRest] = useState<number[]>([]);
  return (
    <div className="grid min-h-full place-items-center p-6">
      <div className="animate-fade-up w-full max-w-md">
        <div className="mb-8">
          <Logo size={44} />
          <h1 className="mt-5 text-[32px] font-bold leading-tight tracking-tight">Bem-vindo ao Study Quest</h1>
          <p className="mt-1 text-[17px] text-ink-400">Transforme suas apostilas em trilhas de estudo.</p>
        </div>
        <div className="space-y-5">
          <Field label="Como você quer ser chamado?">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Seu nome ou apelido" autoFocus maxLength={40} />
            {nameProblem(name) && <p className="mt-1 text-sm text-danger-400">{nameProblem(name)}</p>}
          </Field>
          <Field group label="Meta diária de estudo" hint="Você pode mudar isso a qualquer momento. A sequência conta os dias em que a meta é cumprida.">
            <div className="flex flex-wrap gap-2">
              {[15, 30, 45, 60, 90, 120].map((m) => (
                <button key={m} type="button" onClick={() => setGoal(m)} className={cx('rounded-full border px-4 py-2 text-sm font-medium', goal === m ? 'border-brand-500 bg-brand-500 text-on-brand' : 'border-ink-600 text-ink-300 hover:bg-ink-800')}>
                  {fmtMin(m)}
                </button>
              ))}
            </div>
          </Field>
          <Field group label="Dias de descanso (opcional)" hint="Dias marcados não quebram sua sequência.">
            <div className="flex gap-1.5">
              {WEEKDAYS.map((d, i) => (
                <button key={d} type="button" onClick={() => setRest((r) => (r.includes(i) ? r.filter((x) => x !== i) : [...r, i]))} className={cx('h-9 w-11 rounded-full border text-xs font-medium', rest.includes(i) ? 'border-ink-100 bg-ink-100 text-ink-900' : 'border-ink-600 text-ink-300 hover:bg-ink-800')}>
                  {d}
                </button>
              ))}
            </div>
          </Field>
          <p className="rounded-xl bg-ink-800 px-4 py-3 text-xs leading-relaxed text-ink-300">
            Seus dados ficam salvos <b>somente neste computador</b>. Nenhum material é enviado para a internet sem que você peça
            (por exemplo, ao gerar exercícios com uma IA que você mesmo configurar).
          </p>
          <Button size="lg" className="w-full" disabled={!!nameProblem(name)} onClick={() => save({ name: name.trim(), dailyGoalMinutes: goal, restWeekdays: rest, onboarded: true })}>
            Começar
          </Button>
        </div>
      </div>
    </div>
  );
}
