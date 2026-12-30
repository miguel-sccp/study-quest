import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Backpack, BookOpen, Check, GraduationCap } from 'lucide-react';
import { accountFormError, GRADES, ROLES, schoolLabel, searchSchools, useSaveAccountRole, type AccountRole, type Grade } from '../lib/accountType';
import { Button, ErrorBox, Field, Input, Logo, Spinner, cx } from '../ui/kit';
import { useSession } from '../lib/cloud';
import { guardianEmailError, sendGuardianEmail, setUnder12, useRefreshGuardian } from '../lib/guardian';
import { t } from '../lib/i18n';

const ICONS: Record<AccountRole, typeof Backpack> = { aluno: Backpack, professor: GraduationCap, estudante: BookOpen };
/** Professor vai direto para "Criar minha primeira turma" depois desta tela. */
export const FIRST_CLASS_ROUTE = '#/turmas?primeira=1';

/**
 * Tela de início, logo depois de criar a conta: aluno (diz a série), professor (diz a escola) ou "Só quero estudar".
 * Nenhuma opção vem marcada; o Continuar só acende depois de escolher. Ninguém precisa de professor para usar o app.
 * Dá para trocar depois em Configurações (`embedded`: a mesma tela dentro de Configurações).
 */
export function AccountSetup({ embedded, onDone }: { embedded?: boolean; onDone?: () => void }) {
  const save = useSaveAccountRole();
  const [role, setRole] = useState<AccountRole | null>(null);
  const [grade, setGrade] = useState<Grade | null>(null);
  const [q, setQ] = useState('');
  const [schoolId, setSchoolId] = useState<string | null>(null);
  const [other, setOther] = useState(false);
  const [otherName, setOtherName] = useState('');
  const [city, setCity] = useState('');
  // Idade (só na primeira vez, não em Configurações): menor de 12 precisa da autorização de um dos pais (LGPD art. 14).
  const askAge = !embedded && (role === 'aluno' || role === 'estudante');
  const [under12, setUnder12Answer] = useState<boolean | null>(null);
  const [guardianEmail, setGuardianEmail] = useState('');
  const { session } = useSession();
  const refreshGuardian = useRefreshGuardian();
  const found = useQuery({ queryKey: ['schools', q.trim().toLowerCase()], enabled: role === 'professor' && !other && !schoolId && q.trim().length >= 2, queryFn: () => searchSchools(q), staleTime: 60_000 });
  const problem = accountFormError(role, schoolId, other ? otherName : '', grade)
    ?? (askAge && under12 === null ? t('Diga se você tem 12 anos ou mais.') : null)
    ?? (askAge && under12 ? guardianEmailError(guardianEmail, session?.user.email) : null);
  const go = useMutation({
    mutationFn: async () => {
      // Primeira vez como professor: já abre "Criar minha primeira turma" (antes de sair desta tela).
      if (!embedded && role === 'professor') window.location.hash = FIRST_CLASS_ROUTE;
      await save(role!, other ? null : schoolId, other ? otherName : '', other ? city : '', grade, askAge && under12 !== null ? async () => {
        await setUnder12(under12);
        // Se o e-mail falhar, a tela de espera deixa mandar de novo.
        if (under12) await sendGuardianEmail(guardianEmail).catch(() => {});
        await refreshGuardian();
      } : undefined);
    },
    onSuccess: () => onDone?.(),
  });
  const groups = [...new Set(GRADES.map((g) => g.group))];

  const body = (
    <div className="w-full max-w-md space-y-6">
      {!embedded && (
        <div>
          <Logo size={44} />
          <h1 className="mt-5 text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{t('Como você vai usar o Study Quest?')}</h1>
        </div>
      )}
      <div className="space-y-3" role="radiogroup" aria-label={t('Como você vai usar o Study Quest')}>
        {ROLES.map((r) => {
          const Icon = ICONS[r.id];
          const on = role === r.id;
          return (
            <button key={r.id} type="button" role="radio" aria-checked={on} onClick={() => setRole(r.id)}
              className={cx('flex w-full items-center gap-4 rounded-2xl border px-4 py-4 text-left transition-colors', on ? 'border-brand-500 bg-brand-500/10' : 'border-ink-600 hover:bg-ink-800')}>
              <span className={cx('grid size-12 shrink-0 place-items-center rounded-xl', on ? 'bg-brand-500 text-on-brand' : 'bg-ink-800 text-ink-300')}><Icon className="size-6" /></span>
              <span className="min-w-0 flex-1"><span className="block text-[17px] font-semibold">{t(r.label)}</span><span className="block text-sm text-ink-400">{t(r.hint)}</span></span>
              {on && <Check className="size-5 text-brand-500" />}
            </button>
          );
        })}
      </div>

      {role === 'aluno' && (
        <Field group label={t('Em que série você está?')}>
          {groups.map((g) => (
            <div key={g} className="mb-2">
              <div className="mb-1 text-xs text-ink-400">{t(g)}</div>
              <div className="flex flex-wrap gap-2">
                {GRADES.filter((x) => x.group === g).map((x) => (
                  <button key={x.id} type="button" aria-pressed={grade === x.id} onClick={() => setGrade(x.id)}
                    className={cx('rounded-full border px-4 py-2 text-sm font-medium', grade === x.id ? 'border-brand-500 bg-brand-500 text-on-brand' : 'border-ink-600 text-ink-300 hover:bg-ink-800')}>{t(x.label)}</button>
                ))}
              </div>
            </div>
          ))}
        </Field>
      )}

      {role === 'professor' && (
        <div className="space-y-3">
          {!other ? (
            <>
              <Field label={t('Em qual escola você dá aula?')}>
                <Input value={q} placeholder={t('Digite o nome da escola')} onChange={(e) => { setQ(e.target.value); setSchoolId(null); }} />
              </Field>
              {found.isFetching && <Spinner />}
              {!schoolId && (
                <ul className="space-y-1">
                  {(found.data ?? []).map((s) => (
                    <li key={s.id}>
                      <button type="button" onClick={() => { setSchoolId(s.id); setQ(schoolLabel(s)); }} className="w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-ink-800">{schoolLabel(s)}</button>
                    </li>
                  ))}
                </ul>
              )}
              {schoolId && <p className="flex items-center gap-1.5 text-sm text-brand-400"><Check className="size-4" /> {t('Escola escolhida')}</p>}
              {!schoolId && q.trim().length >= 2 && !found.isFetching && !found.data?.length && <p className="text-sm text-ink-400">{t('Não achei essa escola no catálogo.')}</p>}
              <button type="button" className="text-sm text-brand-400 underline" onClick={() => { setOther(true); setOtherName(schoolId ? '' : q); setSchoolId(null); }}>{t('Minha escola não está na lista (Outra)')}</button>
            </>
          ) : (
            <>
              <Field label={t('Outra: nome da escola')}><Input value={otherName} autoFocus maxLength={160} onChange={(e) => setOtherName(e.target.value)} /></Field>
              <Field label={t('Cidade (opcional)')}><Input value={city} maxLength={80} onChange={(e) => setCity(e.target.value)} /></Field>
              <button type="button" className="text-sm text-brand-400 underline" onClick={() => setOther(false)}>{t('Procurar na lista de novo')}</button>
            </>
          )}
        </div>
      )}

      {askAge && (
        <Field group label={t('Você tem 12 anos ou mais?')}>
          <div className="flex flex-wrap gap-2">
            {([[false, t('Tenho 12 ou mais')], [true, t('Tenho menos de 12')]] as const).map(([v, label]) => (
              <button key={label} type="button" aria-pressed={under12 === v} onClick={() => setUnder12Answer(v)}
                className={cx('rounded-full border px-4 py-2 text-sm font-medium', under12 === v ? 'border-brand-500 bg-brand-500 text-on-brand' : 'border-ink-600 text-ink-300 hover:bg-ink-800')}>{label}</button>
            ))}
          </div>
        </Field>
      )}
      {askAge && under12 && (
        <div className="space-y-2">
          <Field label={t('E-mail de um dos seus pais ou responsável')}>
            <Input type="email" autoComplete="off" value={guardianEmail} maxLength={254} onChange={(e) => setGuardianEmail(e.target.value)} placeholder="nome@exemplo.com" />
          </Field>
          <p className="text-sm text-ink-400">{t('Vamos mandar um link para ele ou ela autorizar. A conta fica liberada depois da autorização.')}</p>
        </div>
      )}

      {go.error && <ErrorBox error={go.error} />}
      <Button size="lg" className="w-full" disabled={!!problem} loading={go.isPending} onClick={() => go.mutate()}>{t('Continuar')}</Button>
      {!embedded && <p className="text-center text-sm text-ink-400">{t('Dá para trocar depois em Configurações.')}</p>}
    </div>
  );
  return embedded ? body : <div className="grid min-h-full place-items-center p-6"><div className="animate-fade-up w-full max-w-md">{body}</div></div>;
}
