import { useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { fmtMin } from '@sq/core';
import { useProfile } from '../lib/settings';
import { Button, Card, Field, Input, cx } from '../ui/kit';

export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function Onboarding() {
  const { save } = useProfile();
  const [name, setName] = useState('');
  const [goal, setGoal] = useState(30);
  const [rest, setRest] = useState<number[]>([]);
  return (
    <div className="grid min-h-full place-items-center p-6">
      <Card className="animate-fade-up w-full max-w-lg p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 text-ink-950"><GraduationCap className="size-6" /></div>
          <div>
            <h1 className="text-xl font-bold">Bem-vindo ao Study Quest</h1>
            <p className="text-sm text-ink-400">Transforme suas apostilas em trilhas de aprendizagem.</p>
          </div>
        </div>
        <div className="space-y-5">
          <Field label="Como você quer ser chamado?">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Seu nome ou apelido" autoFocus maxLength={40} />
          </Field>
          <Field group label="Meta diária de estudo" hint="Você pode mudar isso a qualquer momento. A sequência conta os dias em que a meta é cumprida.">
            <div className="flex flex-wrap gap-2">
              {[15, 30, 45, 60, 90, 120].map((m) => (
                <button key={m} type="button" onClick={() => setGoal(m)} className={cx('rounded-xl border px-3.5 py-2 text-sm font-semibold', goal === m ? 'border-brand-400 bg-brand-500/15 text-brand-300' : 'border-ink-600 text-ink-300 hover:border-ink-500')}>
                  {fmtMin(m)}
                </button>
              ))}
            </div>
          </Field>
          <Field group label="Dias de descanso (opcional)" hint="Dias marcados não quebram sua sequência.">
            <div className="flex gap-1.5">
              {WEEKDAYS.map((d, i) => (
                <button key={d} type="button" onClick={() => setRest((r) => (r.includes(i) ? r.filter((x) => x !== i) : [...r, i]))} className={cx('h-9 w-11 rounded-lg border text-xs font-semibold', rest.includes(i) ? 'border-ink-400 bg-ink-600 text-ink-100' : 'border-ink-700 text-ink-400')}>
                  {d}
                </button>
              ))}
            </div>
          </Field>
          <p className="rounded-xl bg-ink-800 px-4 py-3 text-xs leading-relaxed text-ink-300">
            Seus dados ficam salvos <b>somente neste computador</b>. Nenhum material é enviado para a internet sem que você peça
            (por exemplo, ao gerar exercícios com uma IA que você mesmo configurar).
          </p>
          <Button size="lg" className="w-full" onClick={() => save({ name: name.trim(), dailyGoalMinutes: goal, restWeekdays: rest, onboarded: true })}>
            Começar
          </Button>
        </div>
      </Card>
    </div>
  );
}
