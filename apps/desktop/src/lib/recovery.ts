import { useSyncExternalStore } from 'react';

/**
 * "Esqueci minha senha": o link do e-mail abre sempre o app na web (vale também para quem usa o app
 * instalado), que mostra a tela de criar a senha nova. O que veio no link é lido uma vez, antes das
 * rotas (elas também usam o "#"), e sai do endereço na hora.
 */
export const RECOVERY_PARAM = 'nova-senha';

export type RecoveryLink =
  /** Link padrão do Supabase: o servidor já conferiu e mandou a sessão depois do "#". */
  | { kind: 'session'; accessToken: string; refreshToken: string }
  /** Modelo de e-mail próprio: o código só é gasto ao salvar a senha (antivírus de e-mail abre links sozinho). */
  | { kind: 'token'; tokenHash: string };
export type Recovery = RecoveryLink | { kind: 'expired' };

export function parseRecovery(search: string, hash: string): Recovery | null {
  const q = new URLSearchParams(search);
  if (!q.has(RECOVERY_PARAM)) return null;
  const h = new URLSearchParams(hash.replace(/^#\/?/, ''));
  if (h.has('error') || q.has('error')) return { kind: 'expired' };
  const accessToken = h.get('access_token');
  const refreshToken = h.get('refresh_token');
  if (accessToken && refreshToken) return { kind: 'session', accessToken, refreshToken };
  const tokenHash = q.get('token_hash');
  return tokenHash ? { kind: 'token', tokenHash } : null;
}

let pending: Recovery | null = null;
const listeners = new Set<() => void>();

/** Chamado uma vez, antes de desenhar o app. */
export function takeRecovery() {
  pending = parseRecovery(location.search, location.hash);
  if (pending) history.replaceState(null, '', `${location.pathname}#/`);
}
export function finishRecovery() {
  pending = null;
  listeners.forEach((l) => l());
}
export const useRecovery = () =>
  useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => pending);
