import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { KeyRound, Mail } from 'lucide-react';
import { openRecovery, requestPasswordReset } from '../lib/cloud';
import { finishRecovery, type Recovery, type RecoveryLink } from '../lib/recovery';
import { t } from '../lib/i18n';
import { Button, Card, ErrorBox, Field, Input, Logo } from '../ui/kit';

/** Pede o link por e-mail. Fica no lugar do formulário de entrar. */
export function ForgotPassword({ initialEmail = '', onBack }: { initialEmail?: string; onBack: () => void }) {
  const [email, setEmail] = useState(initialEmail);
  const send = useMutation({ mutationFn: () => requestPasswordReset(email) });
  const valid = /^\S+@\S+\.\S+$/.test(email.trim());
  const back = <Button variant="secondary" className="w-full" onClick={onBack}>{t('Voltar para entrar')}</Button>;
  if (send.isSuccess) {
    return (
      <Card className="max-w-md space-y-4">
        <div>
          <h2 className="text-lg font-semibold">{t('Confira seu e-mail')}</h2>
          <p className="mt-1 text-sm text-ink-300">{t('Se existe uma conta com {email}, o link para criar a senha nova chega em alguns minutos. Olhe também o spam.', { email: email.trim() })}</p>
          <p className="mt-2 text-sm text-ink-300">{t('O link abre no navegador. Depois de criar a senha nova, volte aqui e entre com ela.')}</p>
        </div>
        {back}
      </Card>
    );
  }
  return (
    <Card className="max-w-md">
      <h2 className="text-lg font-semibold">{t('Esqueci minha senha')}</h2>
      <p className="mt-1 mb-4 text-sm text-ink-300">{t('Mandamos um link para o seu e-mail, e por ele você cria uma senha nova.')}</p>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (valid) send.mutate(); }}>
        <Field label={t('E-mail da conta')} hint={t('Precisa ser o e-mail, não o nome de usuário.')}>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" autoFocus />
        </Field>
        {send.error && <ErrorBox error={send.error} />}
        <Button type="submit" className="w-full" disabled={!valid} loading={send.isPending}><Mail className="size-4" /> {t('Mandar o link')}</Button>
        {back}
      </form>
    </Card>
  );
}

/** Tela que o link do e-mail abre (sempre no app da web). */
export function NewPasswordScreen({ recovery }: { recovery: Recovery }) {
  return (
    <div className="grid min-h-full place-items-center overflow-y-auto px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center"><Logo size={48} /></div>
        {recovery.kind === 'expired' ? (
          <>
            <div className="text-center">
              <h1 className="text-2xl font-bold tracking-tight">{t('Este link não vale mais')}</h1>
              <p className="mt-1 text-sm text-ink-400">{t('Ele já foi usado ou venceu. Peça outro aqui embaixo.')}</p>
            </div>
            <ForgotPassword onBack={finishRecovery} />
          </>
        ) : <NewPasswordForm link={recovery} />}
      </div>
    </div>
  );
}

function NewPasswordForm({ link }: { link: RecoveryLink }) {
  const [recovery] = useState(() => openRecovery(link));
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const save = useMutation({ mutationFn: () => recovery.save(password) });
  const different = again.length > 0 && again !== password;
  const valid = password.length >= 6 && again === password;
  if (save.isSuccess) {
    return (
      <Card className="space-y-4">
        <div>
          <h1 className="text-lg font-semibold">{t('Senha trocada')}</h1>
          {save.data && <p className="mt-1 text-sm text-ink-300">{t('A senha nova da conta {email} já está valendo.', { email: save.data })}</p>}
          <p className="mt-2 text-sm text-ink-300">{t('Se você usa o app instalado, volte nele e entre com a senha nova. Os aparelhos que estavam na conta vão pedir para entrar de novo.')}</p>
        </div>
        <Button className="w-full" onClick={finishRecovery}>{t('Continuar no navegador')}</Button>
      </Card>
    );
  }
  return (
    <Card>
      <h1 className="mb-4 text-lg font-semibold">{t('Crie sua senha nova')}</h1>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(); }}>
        <Field label={t('Senha nova')} hint={t('Pelo menos 6 caracteres.')}>
          <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" autoFocus />
        </Field>
        <Field label={t('Repita a senha nova')} hint={different ? <span className="text-danger-400">{t('As duas senhas estão diferentes.')}</span> : undefined}>
          <Input type="password" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" />
        </Field>
        {save.error && <ErrorBox error={save.error} />}
        <Button type="submit" className="w-full" disabled={!valid} loading={save.isPending}><KeyRound className="size-4" /> {t('Salvar senha nova')}</Button>
        <button type="button" onClick={finishRecovery} className="min-h-8 w-full text-sm font-medium text-ink-400 hover:text-ink-100">{t('Agora não')}</button>
      </form>
    </Card>
  );
}
