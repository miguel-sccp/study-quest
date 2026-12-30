import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { openRecovery, requestPasswordReset } from '../lib/cloud';
import { finishRecovery, type Recovery, type RecoveryLink } from '../lib/recovery';
import { t } from '../lib/i18n';
import { Button, Card, cx, ErrorBox, Field, Input } from '../ui/kit';
import { PeekScene } from '../ui/PeekCat';

/** Pede o link por e-mail. Fica no lugar do formulário de entrar. `plain`: já está dentro da folha do gatinho. */
export function ForgotPassword({ initialEmail = '', plain, onBack }: { initialEmail?: string; plain?: boolean; onBack: () => void }) {
  const [email, setEmail] = useState(initialEmail);
  const send = useMutation({ mutationFn: () => requestPasswordReset(email) });
  const valid = /^\S+@\S+\.\S+$/.test(email.trim());
  const card = cx('max-w-md', plain && 'max-w-none border-0 p-0');
  const back = <Button variant="secondary" className="w-full" onClick={onBack}>{t('Voltar para entrar')}</Button>;
  if (send.isSuccess) {
    return (
      <Card className={cx(card, 'space-y-4')}>
        <div>
          <h2 className="text-[24px] font-bold leading-tight">{t('Confira seu e-mail')}</h2>
          <p className="mt-1 text-sm text-ink-300">{t('Se existe uma conta com {email}, o link para criar a senha nova chega em alguns minutos. Olhe também o spam.', { email: email.trim() })}</p>
          <p className="mt-2 text-sm text-ink-300">{t('O link abre no navegador. Depois de criar a senha nova, volte aqui e entre com ela.')}</p>
        </div>
        {back}
      </Card>
    );
  }
  return (
    <Card className={card}>
      <h2 className="text-[24px] font-bold leading-tight">{t('Esqueci minha senha')}</h2>
      <p className="mt-1 mb-4 text-sm text-ink-300">{t('Mandamos um link para o seu e-mail, e por ele você cria uma senha nova.')}</p>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (valid) send.mutate(); }}>
        <Field label={t('E-mail da conta')} hint={t('Precisa ser o e-mail, não o nome de usuário.')}>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" autoFocus />
        </Field>
        {send.error && <ErrorBox error={send.error} />}
        <Button type="submit" size="lg" className="w-full" disabled={!valid} loading={send.isPending}>{t('Mandar o link')}</Button>
        {back}
      </form>
    </Card>
  );
}

const TITLE = 'text-[32px] font-extrabold leading-[1.02] tracking-[-0.02em] text-balance';
const TEXT = 'mt-3 text-[16px] leading-relaxed text-ink-300';

/** Tela que o link do e-mail abre (sempre no app da web). */
export function NewPasswordScreen({ recovery }: { recovery: Recovery }) {
  return (
    <div className="sq-campo flex min-h-full flex-col justify-center overflow-y-auto px-4 py-10">
      <PeekScene streak={1} talk={false} className="mx-auto max-w-[460px]">
        {recovery.kind === 'expired' ? (
          <>
            <h1 className={TITLE}>{t('Este link não vale mais')}</h1>
            <p className={cx(TEXT, 'mb-6')}>{t('Ele já foi usado ou venceu. Peça outro aqui embaixo.')}</p>
            <ForgotPassword plain onBack={finishRecovery} />
          </>
        ) : <NewPasswordForm link={recovery} />}
      </PeekScene>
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
      <>
        <h1 className={TITLE}>{t('Senha trocada')}</h1>
        {save.data && <p className={TEXT}>{t('A senha nova da conta {email} já está valendo.', { email: save.data })}</p>}
        <p className={TEXT}>{t('Se você usa o app instalado, volte nele e entre com a senha nova. Os aparelhos que estavam na conta vão pedir para entrar de novo.')}</p>
        <Button size="lg" className="mt-6 w-full" onClick={finishRecovery}>{t('Continuar no navegador')}</Button>
      </>
    );
  }
  return (
    <>
      <h1 className={cx(TITLE, 'mb-5')}>{t('Crie sua senha nova')}</h1>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(); }}>
        <Field label={t('Senha nova')} hint={t('Pelo menos 6 caracteres.')}>
          <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" autoFocus />
        </Field>
        <Field label={t('Repita a senha nova')} hint={different ? <span className="text-danger-400">{t('As duas senhas estão diferentes.')}</span> : undefined}>
          <Input type="password" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" />
        </Field>
        {save.error && <ErrorBox error={save.error} />}
        <Button type="submit" size="lg" className="w-full" disabled={!valid} loading={save.isPending}>{t('Salvar senha nova')}</Button>
        <Button variant="ghost" type="button" className="w-full" onClick={finishRecovery}>{t('Agora não')}</Button>
      </form>
    </>
  );
}
