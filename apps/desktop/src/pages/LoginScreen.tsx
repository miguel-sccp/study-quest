import { PeekScene } from '../ui/PeekCat';
import { AuthForm } from './ClassesPage';
import { t } from '../lib/i18n';

/**
 * Tela de login obrigatória ao abrir o app (quando há servidor configurado e ninguém entrou).
 * Depois de entrar uma vez, a sessão fica salva no aparelho e o app abre direto, também sem internet.
 * O progresso de estudo continua no aparelho; a conta serve para IA do Study Quest, Premium, foto, ranking e turmas.
 */
export function LoginScreen() {
  return (
    <div className="sq-campo min-h-full overflow-y-auto px-4 py-8 sm:px-10 sm:py-14">
      <div className="mx-auto grid min-h-full max-w-5xl gap-6 lg:grid-cols-[minmax(0,1fr)_440px] lg:items-center lg:gap-14">
        <div>
          <h1 className="text-[40px] font-extrabold leading-[0.98] tracking-[-0.025em] text-balance sm:text-[60px]">{t('Entre no Study Quest')}</h1>
          <p className="mt-4 max-w-md text-[17px] leading-relaxed text-white/90">{t('Entre ou crie sua conta para usar o app. Seu progresso fica neste aparelho e numa cópia na sua conta.')}</p>
        </div>
        <PeekScene streak={1} className="mx-auto max-w-[460px]">
          <AuthForm plain />
        </PeekScene>
      </div>
    </div>
  );
}

/** Só os testes automáticos (E2E) pulam o login, com VITE_E2E=1 no servidor de desenvolvimento. */
export const loginBypass = import.meta.env.DEV && import.meta.env.VITE_E2E === '1';
