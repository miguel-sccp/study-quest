import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { accountFormError, DEFAULT_ROLE, ROLES, schoolLabel, searchSchools, useSaveAccountRole, type AccountRole } from '../lib/accountType';
import { Button, ErrorBox, Field, Input, Logo, Spinner, cx } from '../ui/kit';

/** Tela de início, logo depois de criar a conta: quem é você? Professor também diz a escola. */
export function AccountSetup() {
  const save = useSaveAccountRole();
  const [role, setRole] = useState<AccountRole>(DEFAULT_ROLE);
  const [q, setQ] = useState('');
  const [schoolId, setSchoolId] = useState<string | null>(null);
  const [other, setOther] = useState(false);
  const [otherName, setOtherName] = useState('');
  const [city, setCity] = useState('');
  const [tried, setTried] = useState(false);
  const found = useQuery({ queryKey: ['schools', q.trim().toLowerCase()], enabled: role === 'professor' && !other && q.trim().length >= 2, queryFn: () => searchSchools(q), staleTime: 60_000 });
  const problem = accountFormError(role, schoolId, other ? otherName : '');
  const go = useMutation({ mutationFn: () => save(role, other ? null : schoolId, other ? otherName : '', other ? city : '') });

  return (
    <div className="grid min-h-full place-items-center p-6">
      <div className="animate-fade-up w-full max-w-md space-y-6">
        <div>
          <Logo size={44} />
          <h1 className="mt-5 text-[30px] font-bold leading-tight tracking-tight">Como você vai usar o Study Quest?</h1>
          <p className="mt-1 text-[16px] text-ink-400">Dá para mudar depois.</p>
        </div>
        <div className="space-y-2" role="radiogroup" aria-label="Tipo de conta">
          {ROLES.map((r) => (
            <button key={r.id} type="button" role="radio" aria-checked={role === r.id} onClick={() => setRole(r.id)}
              className={cx('flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left', role === r.id ? 'border-brand-500 bg-brand-500/10' : 'border-ink-600 hover:bg-ink-800')}>
              <span className="min-w-0 flex-1"><span className="block font-semibold">{r.label}</span><span className="block text-sm text-ink-400">{r.hint}</span></span>
              {role === r.id && <Check className="size-5 text-brand-500" />}
            </button>
          ))}
        </div>

        {role === 'professor' && (
          <div className="space-y-3">
            {!other ? (
              <>
                <Field label="Em qual escola você dá aula?">
                  <Input value={q} autoFocus placeholder="Digite o nome da escola" onChange={(e) => { setQ(e.target.value); setSchoolId(null); }} />
                </Field>
                {found.isFetching && <Spinner />}
                <ul className="space-y-1">
                  {(found.data ?? []).map((s) => (
                    <li key={s.id}>
                      <button type="button" onClick={() => { setSchoolId(s.id); setQ(schoolLabel(s)); }} className={cx('w-full rounded-xl px-3 py-2 text-left text-sm', schoolId === s.id ? 'bg-brand-500/15 font-semibold' : 'hover:bg-ink-800')}>{schoolLabel(s)}</button>
                    </li>
                  ))}
                </ul>
                {q.trim().length >= 2 && !found.isFetching && !found.data?.length && <p className="text-sm text-ink-400">Não achei essa escola no catálogo.</p>}
                <button type="button" className="text-sm text-brand-400 underline" onClick={() => { setOther(true); setOtherName(q); setSchoolId(null); }}>Minha escola não está na lista (Outra)</button>
              </>
            ) : (
              <>
                <Field label="Outra: nome da escola"><Input value={otherName} autoFocus maxLength={160} onChange={(e) => setOtherName(e.target.value)} /></Field>
                <Field label="Cidade (opcional)"><Input value={city} maxLength={80} onChange={(e) => setCity(e.target.value)} /></Field>
                <button type="button" className="text-sm text-brand-400 underline" onClick={() => setOther(false)}>Procurar na lista de novo</button>
              </>
            )}
          </div>
        )}

        {tried && problem && <p className="text-sm text-danger-400">{problem}</p>}
        {go.error && <ErrorBox error={go.error} />}
        <Button size="lg" className="w-full" loading={go.isPending} onClick={() => { setTried(true); if (!problem) go.mutate(); }}>Continuar</Button>
      </div>
    </div>
  );
}
