import { Logo } from '../ui/kit';
import { AuthForm } from './ClassesPage';

/**
 * Tela de login ao abrir o app (quando há servidor configurado e ninguém entrou).
 * "Agora não" deixa usar sem conta até fechar o app; na próxima abertura a tela volta.
 * O progresso continua no aparelho: a conta serve para Premium, foto, ranking e turmas.
 */
const SKIP_KEY = 'sq-login-skip';
export const loginSkipped = () => {
  try {
    return sessionStorage.getItem(SKIP_KEY) === '1';
  } catch {
    return false;
  }
};

export function LoginScreen({ onSkip }: { onSkip: () => void }) {
  return (
    <div className="grid min-h-full place-items-center overflow-y-auto px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Logo size={48} />
          <h1 className="text-2xl font-bold tracking-tight">Entre no Study Quest</h1>
          <p className="text-sm text-ink-400">Com a conta você usa a IA do Study Quest, o Premium, a foto de perfil, o ranking e as turmas. Seu progresso de estudo fica neste aparelho.</p>
        </div>
        <AuthForm />
        <button
          type="button"
          className="mx-auto block text-sm text-ink-400 underline hover:text-ink-200"
          onClick={() => {
            try {
              sessionStorage.setItem(SKIP_KEY, '1');
            } catch {
              /* storage unavailable */
            }
            onSkip();
          }}
        >
          Agora não, usar sem conta
        </button>
      </div>
    </div>
  );
}
