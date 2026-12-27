import { Logo } from '../ui/kit';
import { AuthForm } from './ClassesPage';
import { t } from '../lib/i18n';

/**
 * Tela de login obrigatória ao abrir o app (quando há servidor configurado e ninguém entrou).
 * Depois de entrar uma vez, a sessão fica salva no aparelho e o app abre direto, também sem internet.
 * O progresso de estudo continua no aparelho; a conta serve para IA do Study Quest, Premium, foto, ranking e turmas.
 */
export function LoginScreen() {
  return (
    <div className="grid min-h-full place-items-center overflow-y-auto px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Logo size={48} />
          <h1 className="text-[34px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">{t('Entre no Study Quest')}</h1>
          <p className="mt-2 max-w-2xl text-[16px] leading-relaxed text-ink-400">{t('Entre ou crie sua conta para usar o app. Seu progresso de estudo fica neste aparelho.')}</p>
        </div>
        <AuthForm />
      </div>
    </div>
  );
}

/** Só os testes automáticos (E2E) pulam o login, com VITE_E2E=1 no servidor de desenvolvimento. */
export const loginBypass = import.meta.env.DEV && import.meta.env.VITE_E2E === '1';
