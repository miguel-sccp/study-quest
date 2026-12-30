import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { MailCheck, ShieldCheck } from 'lucide-react';
import { deleteAccount, signOut, useSession } from '../lib/cloud';
import { guardianEmailError, maskEmail, sendGuardianEmail, setUnder12, useRefreshGuardian, type GuardianInfo } from '../lib/guardian';
import { Button, ErrorBox, Field, Input, Logo, Modal } from '../ui/kit';
import { t } from '../lib/i18n';

/**
 * Conta de quem tem menos de 12 anos: só é usada depois que um dos pais ou o responsável autoriza
 * (LGPD, art. 14, §1º). Também pergunta a idade a quem criou a conta antes desta versão.
 */
export function GuardianGate({ info }: { info: GuardianInfo }) {
  const { session } = useSession();
  const refresh = useRefreshGuardian();
  const [email, setEmail] = useState('');
  const [changing, setChanging] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const own = session?.user.email ?? null;

  const age = useMutation({ mutationFn: (under12: boolean) => setUnder12(under12), onSuccess: () => refresh() });
  const send = useMutation({
    mutationFn: (to: string) => sendGuardianEmail(to),
    onSuccess: async () => { setChanging(false); await refresh(); },
  });
  const check = useMutation({ mutationFn: async () => { await refresh(); } });
  const out = useMutation({ mutationFn: signOut });
  const del = useMutation({ mutationFn: deleteAccount });
  const problem = guardianEmailError(email, own);

  const emailForm = (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!problem) send.mutate(email); }}>
      <Field label={t('E-mail de um dos seus pais ou responsável')}>
        <Input type="email" autoComplete="off" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} placeholder="nome@exemplo.com" />
      </Field>
      {send.error && <ErrorBox error={send.error} />}
      <Button type="submit" size="lg" className="w-full" disabled={!!problem} loading={send.isPending}>{t('Mandar o e-mail')}</Button>
    </form>
  );

  let body;
  if (info.status === 'sem_resposta') {
    body = (
      <>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight">{t('Antes de continuar: você tem 12 anos ou mais?')}</h1>
        <p className="text-ink-400">{t('Para quem tem menos de 12 anos, a lei pede que um dos pais ou o responsável autorize a conta.')}</p>
        {age.error && <ErrorBox error={age.error} />}
        <div className="grid grid-cols-2 gap-3">
          <Button size="lg" variant="secondary" loading={age.isPending && age.variables === false} onClick={() => age.mutate(false)}>{t('Tenho 12 ou mais')}</Button>
          <Button size="lg" variant="secondary" loading={age.isPending && age.variables === true} onClick={() => age.mutate(true)}>{t('Tenho menos de 12')}</Button>
        </div>
      </>
    );
  } else if (info.status === 'sem_email') {
    body = (
      <>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight">{t('Peça a autorização de um dos seus pais')}</h1>
        <p className="text-ink-400">{t('Vamos mandar um e-mail para ele ou ela com um link. Quando autorizar, a sua conta fica liberada.')}</p>
        {emailForm}
        <button type="button" className="text-sm text-ink-400 underline" onClick={() => age.mutate(false)}>{t('Errei: tenho 12 anos ou mais')}</button>
      </>
    );
  } else if (info.status === 'recusado') {
    body = (
      <>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight">{t('Seu responsável não autorizou a conta')}</h1>
        <p className="text-ink-400">{t('Por isso a conta não pode ser usada. Se foi engano, peça para ele abrir o link do e-mail de novo e autorizar.')}</p>
        {check.error && <ErrorBox error={check.error} />}
        <Button size="lg" className="w-full" loading={check.isPending} onClick={() => check.mutate()}>{t('Conferir de novo')}</Button>
        <Button variant="danger" className="w-full" onClick={() => setConfirmDelete(true)}>{t('Excluir a conta')}</Button>
      </>
    );
  } else {
    body = (
      <>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight">{t('Falta seu responsável autorizar')}</h1>
        <p className="text-ink-400">
          {t('Mandamos um e-mail para {email}. Peça para ele abrir o link e autorizar. Se não aparecer, vale olhar o spam.', { email: info.email ? maskEmail(info.email) : t('o seu responsável') })}
        </p>
        {check.error && <ErrorBox error={check.error} />}
        <Button size="lg" className="w-full" loading={check.isPending} onClick={() => check.mutate()}><MailCheck className="size-5" /> {t('Já autorizou? Conferir')}</Button>
        {changing ? emailForm : (
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" loading={send.isPending} disabled={!info.email} onClick={() => info.email && send.mutate(info.email)}>{t('Mandar de novo')}</Button>
            <Button variant="secondary" onClick={() => setChanging(true)}>{t('Trocar o e-mail')}</Button>
          </div>
        )}
        {!changing && send.error && <ErrorBox error={send.error} />}
      </>
    );
  }

  return (
    <div className="grid min-h-full place-items-center overflow-y-auto p-6">
      <div className="animate-fade-up w-full max-w-md space-y-5">
        <div className="flex items-center gap-3"><Logo size={40} /><ShieldCheck className="size-6 text-brand-400" aria-hidden /></div>
        {body}
        <p className="text-xs text-ink-500">{t('A Lei Geral de Proteção de Dados pede a autorização de um dos pais para contas de crianças. Mais detalhes na Política de Privacidade, no site do Study Quest.')}</p>
        <div className="flex flex-wrap items-center justify-end gap-3 text-sm">
          <button type="button" className="text-ink-400 underline" disabled={out.isPending} onClick={() => out.mutate()}>{t('Sair da conta')}</button>
        </div>
      </div>
      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title={t('Excluir a conta?')}
        footer={<><Button variant="secondary" onClick={() => setConfirmDelete(false)}>{t('Cancelar')}</Button><Button variant="danger" loading={del.isPending} onClick={() => del.mutate()}>{t('Excluir para sempre')}</Button></>}>
        <p className="text-ink-300">{t('A conta e o que estiver guardado nela serão apagados.')}</p>
        {del.error && <ErrorBox error={del.error} />}
      </Modal>
    </div>
  );
}
