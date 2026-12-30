import { useQuery, useQueryClient } from '@tanstack/react-query';
import { cloud, cloudConfigured, cloudError } from './cloud';
import { t } from './i18n';

/**
 * Autorização do responsável (LGPD, art. 14, §1º): conta de quem tem menos de 12 anos só é usada depois que
 * um dos pais ou o responsável autoriza pelo link do e-mail (página responsavel.html do site).
 * Enquanto isso o app mostra a tela de espera (GuardianGate) e não sincroniza nada com a conta.
 * Professor nunca passa por aqui.
 */
export type GuardianStatus = 'nao_precisa' | 'sem_resposta' | 'sem_email' | 'pendente' | 'confirmado' | 'recusado';
export interface GuardianInfo { status: GuardianStatus; email: string | null; lastSentAt: string | null }

const STATUSES: GuardianStatus[] = ['nao_precisa', 'sem_resposta', 'sem_email', 'pendente', 'confirmado', 'recusado'];

/** A conta fica travada nesta situação? */
export const guardianBlocks = (s: GuardianStatus | null | undefined): boolean =>
  s === 'sem_resposta' || s === 'sem_email' || s === 'pendente' || s === 'recusado';

export function guardianEmailError(email: string, ownEmail?: string | null): string | null {
  const e = email.trim().toLowerCase();
  if (!e) return t('Escreva o e-mail de um dos seus pais ou responsável.');
  if (e.length < 6 || e.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return t('Confira o e-mail: falta alguma parte.');
  if (ownEmail && e === ownEmail.trim().toLowerCase()) return t('Esse é o e-mail da sua conta. Use o e-mail de um dos seus pais ou responsável.');
  return null;
}

/** m***@gmail.com: mostra só o começo, para a criança reconhecer qual e-mail digitou. */
export function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  if (!user || !domain) return email;
  return `${user.slice(0, Math.min(2, user.length))}${'*'.repeat(Math.max(1, Math.min(6, user.length - 2)))}@${domain}`;
}

export function parseGuardianRow(row: unknown): GuardianInfo | null {
  const r = row as { status?: string; guardian_email?: string | null; last_sent_at?: string | null } | null;
  if (!r || !STATUSES.includes(r.status as GuardianStatus)) return null;
  return { status: r.status as GuardianStatus, email: r.guardian_email ?? null, lastSentAt: r.last_sent_at ?? null };
}

/** Situação da conta. Sem internet ou servidor antigo (sem a função): não trava o app. */
export function useGuardianStatus(userId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['guardian', userId],
    enabled: cloudConfigured && !!userId && enabled,
    retry: false,
    staleTime: 30_000,
    queryFn: async (): Promise<GuardianInfo | null> => {
      const { data, error } = await cloud().rpc('my_guardian_status');
      if (error) return null;
      return parseGuardianRow((data as unknown[] | null)?.[0] ?? null);
    },
  });
}

export function useRefreshGuardian() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['guardian'] });
}

export async function setUnder12(under12: boolean): Promise<void> {
  const { error } = await cloud().rpc('set_under_12', { p_under_12: under12 });
  if (error) {
    if (/role_required/.test(error.message)) throw new Error(t('Escolha primeiro como você vai usar o Study Quest.'));
    throw cloudError(error);
  }
}

/** Manda (ou manda de novo) o e-mail para o responsável. */
export async function sendGuardianEmail(email: string): Promise<void> {
  const { error } = await cloud().functions.invoke('responsavel', { body: { email: email.trim().toLowerCase() } });
  if (!error) return;
  const ctx = (error as { context?: Response }).context;
  const body = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) as { message?: string } | null : null;
  throw new Error(body?.message ?? t('Não conseguimos mandar o e-mail agora. Confira a internet e tente de novo.'));
}
