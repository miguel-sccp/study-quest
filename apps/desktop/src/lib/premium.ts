import { useSyncExternalStore } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { cloud, cloudConfigured, cloudError, useSession } from './cloud';
import { isTauri, SITE_URL } from '../platform/env';
import { t, tk } from './i18n';

/**
 * Plano Premium. A compra é feita no site (checkout da Kiwify) com o mesmo e-mail da conta;
 * o servidor grava o acesso em premium_access e a função "ia" passa a usar o limite maior.
 */
/** Seção de planos do site publicado no GitHub Pages (a mesma página dos downloads). */
export const PREMIUM_SITE_URL = `${SITE_URL}#planos`;

export type PremiumPlan = 'premium' | 'professor';
/** source 'moderador' = plano escolhido por um moderador ou pelo dono (sem prazo de verdade). */
export interface PremiumStatus { plan: PremiumPlan | null; until: string | null; expired: boolean; source?: string | null }

/** Pedidos de IA por dia em cada plano (iguais aos padrões da função "ia" no servidor). */
export const DAILY_LIMIT: Record<'free' | PremiumPlan, number> = { free: 7, premium: 200, professor: 400 };

// Último plano visto, guardado no aparelho para o Premium valer também sem internet (até a data paga).
const CACHE_KEY = 'sq-premium';
const EVENT = 'sq-premium-change';
export function onPremiumChange(cb: () => void): () => void {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}
function saveCache(s: PremiumStatus) {
  try {
    const before = localStorage.getItem(CACHE_KEY);
    const now = JSON.stringify({ plan: s.plan, until: s.until });
    localStorage.setItem(CACHE_KEY, now);
    if (before !== now) window.dispatchEvent(new Event(EVENT));
  } catch {
    /* storage unavailable */
  }
}
/** Plano em vigor agora, sem rede: o que o servidor disse por último, se ainda não venceu. */
export function currentPlan(): PremiumPlan | null {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as { plan: PremiumPlan | null; until: string | null } | null;
    if (c?.plan && c.until && Date.parse(c.until) > Date.now()) return c.plan;
  } catch {
    /* storage unavailable */
  }
  return null;
}
export const isPremiumNow = () => currentPlan() !== null;

export function usePremium() {
  const { session } = useSession();
  return useQuery({
    queryKey: ['premium', session?.user.id],
    enabled: cloudConfigured && !!session,
    queryFn: async (): Promise<PremiumStatus> => {
      const { data, error } = await cloud().from('premium_access').select('plan, until, source').maybeSingle();
      if (error) {
        // Tabela ainda não criada no servidor: trata como grátis.
        if (/premium_access|does not exist|schema cache/i.test(error.message)) return { plan: null, until: null, expired: false };
        throw cloudError(error);
      }
      const row = data as { plan: PremiumPlan; until: string; source?: string } | null;
      if (!row) {
        saveCache({ plan: null, until: null, expired: false });
        return { plan: null, until: null, expired: false };
      }
      const active = Date.parse(row.until) > Date.now();
      const status = { plan: active ? row.plan : null, until: row.until, expired: !active, source: row.source ?? null };
      saveCache(status);
      return status;
    },
  });
}

/** Mensagens para os erros do resgate de código (resgatar_codigo_premium no servidor). Marcadas com tk(); traduzidas com t() ao montar o erro. */
export const CODE_ERRORS: Record<string, string> = {
  nao_encontrado: tk('Código não encontrado. Confira as letras e números.'),
  usado: tk('Este código já foi usado.'),
  login: tk('Entre na sua conta antes de ativar o código.'),
  limite: tk('Muitas tentativas erradas. Espere 15 minutos e tente de novo.'),
};

/** Deixa o código só com letras e números, em maiúsculas (aceita com ou sem traço). */
export const cleanPremiumCode = (code: string) => code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();

export function redeemResult(data: unknown): { plan: PremiumPlan; until: string } {
  const r = (data ?? {}) as { ok?: boolean; plan?: PremiumPlan; until?: string; erro?: string };
  if (r.ok && r.plan && r.until) return { plan: r.plan, until: r.until };
  const known = CODE_ERRORS[r.erro ?? ''];
  throw new Error(known ? t(known) : t('Não foi possível ativar o código.'));
}

export async function redeemPremiumCode(code: string): Promise<{ plan: PremiumPlan; until: string }> {
  const clean = cleanPremiumCode(code);
  if (clean.length < 10) throw new Error(t('Digite o código completo.'));
  const { data, error } = await cloud().rpc('resgatar_codigo_premium', { p_code: clean });
  if (error) throw cloudError(error);
  const row = redeemResult(data);
  saveCache({ plan: row.plan, until: row.until, expired: false });
  return row;
}

export function useRefreshPremium() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: ['premium'] }), qc.invalidateQueries({ queryKey: ['builtin-ai-usage'] })]);
}

/**
 * Premium grátis (enquanto a venda pela Kiwify não está ligada). O servidor diz em premium_config se está
 * ligado; quando a tabela não existe ou está desligado, o app volta a mandar para o site de venda.
 */
export interface PremiumOffer { free: boolean; days: number }
const FREE_KEY = 'sq-premium-free';
const freeModeCached = () => {
  try {
    return localStorage.getItem(FREE_KEY) === '1';
  } catch {
    return false;
  }
};
export function usePremiumOffer() {
  return useQuery({
    queryKey: ['premium-offer'],
    enabled: cloudConfigured,
    staleTime: 5 * 60_000,
    initialData: freeModeCached() ? { free: true, days: 30 } : undefined,
    // O valor guardado no aparelho pode estar velho (ex.: a venda foi ligada depois): busca de novo na hora.
    initialDataUpdatedAt: 0,
    queryFn: async (): Promise<PremiumOffer> => {
      const { data, error } = await cloud().from('premium_config').select('free_enabled, free_days').maybeSingle();
      const row = data as { free_enabled: boolean; free_days: number } | null;
      const offer = !error && row ? { free: row.free_enabled, days: row.free_days } : { free: false, days: 0 };
      try {
        localStorage.setItem(FREE_KEY, offer.free ? '1' : '0');
      } catch {
        /* storage unavailable */
      }
      return offer;
    },
  });
}

const FREE_ERRORS: [RegExp, string][] = [
  [/free_off/, tk('O Premium grátis acabou. Veja os planos no site.')],
  [/login/, tk('Entre na sua conta antes de ativar o Premium.')],
];

export async function claimFreePremium(): Promise<{ plan: PremiumPlan; until: string }> {
  const { data, error } = await cloud().rpc('claim_free_premium');
  if (error) {
    for (const [re, text] of FREE_ERRORS) if (re.test(error.message)) throw new Error(t(text));
    throw cloudError(error);
  }
  const row = (data as { plan: PremiumPlan; until: string }[] | null)?.[0];
  if (!row) throw new Error(t('Não foi possível ativar o Premium.'));
  saveCache({ plan: row.plan, until: row.until, expired: false });
  return row;
}

/**
 * Botões "Assinar/Torne-se Premium" do app. Com o modo de teste ligado, abre o checkout de teste do próprio app
 * (CheckoutPage, que não cobra nada); senão, abre o site de venda (no navegador do sistema no app instalado, na mesma aba na web).
 */
export async function openPremiumSite(): Promise<void> {
  if (await freeModeNow()) {
    window.location.hash = '#/premium/assinar';
    return;
  }
  await openSaleSite();
}

/** Pergunta ao servidor se o Premium grátis está ligado; sem resposta, usa o último valor guardado. */
async function freeModeNow(): Promise<boolean> {
  if (!cloudConfigured) return freeModeCached();
  try {
    const { data, error } = await cloud().from('premium_config').select('free_enabled').maybeSingle();
    if (error) return freeModeCached();
    const free = !!(data as { free_enabled?: boolean } | null)?.free_enabled;
    try {
      localStorage.setItem(FREE_KEY, free ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
    return free;
  } catch {
    return freeModeCached();
  }
}

/**
 * Abre a seção de planos do site de venda (Kiwify), sem passar pelo checkout de teste.
 * No navegador abre na mesma aba: o iPhone (Safari e app na tela de início) ignora janela nova
 * aberta pelo app, e o site é do mesmo endereço do app.
 */
export async function openSaleSite(): Promise<void> {
  if (isTauri) {
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(PREMIUM_SITE_URL);
  } else {
    window.location.assign(PREMIUM_SITE_URL);
  }
}

export const planLabel = (p: PremiumPlan | null) => (p === 'professor' ? t('Professor') : p === 'premium' ? 'Premium' : t('Grátis'));

/** Plano em vigor para a interface: o do servidor quando já respondeu, senão o guardado no aparelho (funciona offline). */
export function usePlan(): PremiumPlan | null {
  const q = usePremium();
  const cached = useSyncExternalStore(onPremiumChange, currentPlan);
  return q.data ? q.data.plan : cached;
}
