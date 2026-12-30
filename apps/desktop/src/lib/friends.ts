import { useEffect, useRef } from 'react';
import type { Repo } from '@sq/core';
import { cloud, cloudError } from './cloud';
import { t, tk } from './i18n';

/**
 * Amigos e desafio semanal. O servidor guarda só quem é amigo de quem e o XP feito na semana;
 * o progresso continua no aparelho e na conta de cada um.
 */

export type FriendStatus = 'eu' | 'amigo' | 'recebido' | 'enviado';
export interface FriendRow { userId: string; name: string; username: string | null; status: FriendStatus; weekXp: number; lastWeekXp: number }

/** Segunda-feira 00:00 no horário do aparelho (a semana do desafio vai de segunda a domingo). */
export function weekStart(now = new Date()): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = (d.getDay() + 6) % 7; // segunda = 0
  d.setDate(d.getDate() - dow);
  return d;
}

/** Dias que faltam para o desafio acabar (domingo conta como 1). */
export function daysLeftInWeek(now = new Date()): number {
  return 7 - ((now.getDay() + 6) % 7);
}

export async function weekXp(repo: Repo, now = new Date()): Promise<number> {
  return (await repo.xpSince(weekStart(now).toISOString())).reduce((s, e) => s + e.amount, 0);
}

/** Você e seus amigos, do maior XP da semana para o menor. */
export function challengeStandings(rows: FriendRow[]): FriendRow[] {
  return rows.filter((r) => r.status === 'eu' || r.status === 'amigo').sort((a, b) => b.weekXp - a.weekXp || a.name.localeCompare(b.name));
}

/** Quem venceu a semana passada (só se alguém fez XP e há pelo menos um amigo). */
export function lastWeekWinner(rows: FriendRow[]): FriendRow | null {
  const people = rows.filter((r) => r.status === 'eu' || r.status === 'amigo');
  if (people.length < 2) return null;
  const top = [...people].sort((a, b) => b.lastWeekXp - a.lastWeekXp)[0]!;
  return top.lastWeekXp > 0 ? top : null;
}

export const displayName = (r: FriendRow) => r.name.trim() || (r.username ? `@${r.username}` : t('Sem nome'));

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await cloud().rpc(fn, args);
  if (error) throw cloudError(error);
  return data as T;
}

export async function friendsOverview(): Promise<FriendRow[]> {
  const rows = await call<{ user_id: string; display_name: string; username: string | null; status: FriendStatus; week_xp: number; last_week_xp: number }[]>('friends_overview');
  return (rows ?? []).map((r) => ({ userId: r.user_id, name: r.display_name, username: r.username, status: r.status, weekXp: r.week_xp, lastWeekXp: r.last_week_xp }));
}

const ADD_MESSAGES: Record<string, string> = {
  nao_encontrado: tk('Ninguém com esse nome de usuário. Confira com seu amigo.'),
  voce_mesmo: tk('Esse é o seu nome de usuário.'),
  ja_amigos: tk('Vocês já são amigos.'),
  ja_enviado: tk('Você já mandou um pedido para essa pessoa. Agora é só ela aceitar.'),
  limite: tk('Você mandou muitos pedidos hoje. Tente de novo amanhã.'),
  login: tk('Entre na sua conta primeiro.'),
};
/** Devolve a frase para mostrar quando deu certo; joga erro com a explicação quando não deu. */
export async function addFriend(username: string): Promise<string> {
  const res = await call<string>('add_friend', { p_username: username.trim().toLowerCase().replace(/^@/, '') });
  if (res === 'enviado') return t('Pedido enviado. Quando a pessoa aceitar, ela aparece no desafio da semana.');
  if (res === 'aceito') return t('Vocês agora são amigos.');
  const known = ADD_MESSAGES[res];
  throw new Error(known ? t(known) : t('Não foi possível mandar o pedido.'));
}
export interface FoundPerson { name: string; username: string }
/** Procura pelo nome só entre quem ligou "Deixar me acharem pelo nome". */
export async function searchFriends(name: string): Promise<FoundPerson[]> {
  const { data, error } = await cloud().rpc('search_friends', { p_name: name.trim() });
  if (error) throw /search_limit/.test(error.message) ? new Error(t('Você procurou muitas vezes hoje. Tente de novo amanhã.')) : cloudError(error);
  return ((data ?? []) as { display_name: string; username: string }[]).map((r) => ({ name: r.display_name, username: r.username }));
}
export const myFriendSearch = () => call<boolean>('my_friend_search');
export const setFriendSearch = (on: boolean) => call<void>('set_friend_search', { p_on: on });
export const answerFriend = (userId: string, accept: boolean) => call<void>('answer_friend', { p_user: userId, p_accept: accept });
export const removeFriend = (userId: string) => call<void>('remove_friend', { p_user: userId });
export const reportWeekXp = (xp: number) => call<number>('report_week_xp', { p_xp: Math.max(0, Math.floor(xp)) });

/** Manda o XP da semana para o desafio a cada 2 minutos (só quando mudou) e ao sair do app. */
export function useWeekXpReporter(repo: Repo, userId: string | null, enabled: boolean) {
  const last = useRef<string>('');
  useEffect(() => {
    if (!enabled || !userId) return;
    const tick = async () => {
      try {
        const xp = await weekXp(repo);
        const key = `${userId}:${weekStart().toISOString()}:${xp}`;
        if (key === last.current) return;
        await reportWeekXp(xp);
        last.current = key;
      } catch {
        /* sem internet: tenta de novo depois */
      }
    };
    void tick();
    const id = setInterval(() => void tick(), 120_000);
    const onHide = () => { if (document.visibilityState === 'hidden') void tick(); };
    document.addEventListener('visibilitychange', onHide);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onHide); };
  }, [repo, userId, enabled]);
}
