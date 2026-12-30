import { useQuery } from '@tanstack/react-query';
import type { AccountRole, Grade } from './accountType';
import { cloud, cloudConfigured, useSession } from './cloud';
import { usePremium } from './premium';

/**
 * Anúncio do próprio Premium depois da lição (enquanto não há parceiro).
 * Só na conta grátis, uma vez a cada 3 lições concluídas, e nunca nas trilhas de turma.
 * Para decidir, o app olha só o plano, a série e a contagem guardada neste aparelho. Nada disso é enviado.
 */
export const AD_EVERY = 3;

/**
 * Criança (menos de 12 anos) não vê: anúncio com personagem dirigido a criança é abusivo
 * (CDC, art. 37, §2º; Decreto 12.880/2026, art. 31; Resolução Conanda 163/2014, art. 2º).
 * Quem não disse a série também não vê, porque o app não sabe se é criança. No 6º ano há alunos de 11 anos.
 */
const TEEN_OR_ADULT: Grade[] = ['f7', 'f8', 'f9', '1', '2', '3', 'faculdade'];
export function adAllowed(role: AccountRole | null | undefined, grade: Grade | null | undefined): boolean {
  if (role === 'professor') return true;
  return role === 'aluno' && !!grade && TEEN_OR_ADULT.includes(grade);
}

/** `n`: lições desde o último anúncio. `told`: já avisamos, antes do primeiro, que os anúncios existem. */
export interface AdState { n: number; told: boolean }
const KEY = 'sq-anuncio';
type Store = Pick<Storage, 'getItem' | 'setItem'>;
function storage(): Store | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadAd(store: Store | null = storage()): AdState {
  try {
    const v = JSON.parse(store?.getItem(KEY) ?? 'null') as Partial<AdState> | null;
    return { n: Math.max(0, Math.floor(Number(v?.n) || 0)), told: v?.told === true };
  } catch {
    return { n: 0, told: false };
  }
}
/** Diz se guardou: sem espaço no aparelho não dá para contar, então não mostra nada. */
function saveAd(s: AdState, store: Store | null): boolean {
  try {
    store?.setItem(KEY, JSON.stringify(s));
    return !!store;
  } catch {
    return false;
  }
}

/** Conta mais uma lição concluída. `notice`: é a hora do aviso que vem antes do primeiro anúncio. */
export function countLesson(store: Store | null = storage()): { notice: boolean } {
  const s = loadAd(store);
  const ok = saveAd({ n: s.n + 1, told: true }, store);
  return { notice: ok && !s.told };
}

/** Hora do anúncio? Se for, já recomeça a contagem. */
export function takeAd(store: Store | null = storage()): boolean {
  const s = loadAd(store);
  return s.told && s.n >= AD_EVERY && saveAd({ ...s, n: 0 }, store);
}

/** Só os testes automáticos (E2E, sem login) escolhem a conta por aqui. */
const testAccount = import.meta.env.DEV && import.meta.env.VITE_E2E === '1';

/** Esta conta pode ver o anúncio? Na dúvida (sem internet, sem resposta do servidor), não. */
export function useAdAllowed(): boolean {
  const { session } = useSession();
  const premium = usePremium();
  const info = useQuery({
    queryKey: ['ad-account', session?.user.id],
    enabled: cloudConfigured && !!session && premium.data?.plan === null,
    staleTime: 60 * 60_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await cloud().rpc('my_account_info');
      if (error) return false;
      const row = (data as { role: AccountRole; grade: Grade | null }[] | null)?.[0];
      return adAllowed(row?.role, row?.grade);
    },
  });
  if (testAccount && !session) return adAllowed('aluno', localStorage.getItem('sq-e2e-serie') as Grade | null);
  return premium.data?.plan === null && info.data === true;
}
