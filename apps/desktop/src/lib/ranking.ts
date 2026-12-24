import { cloud, cloudError } from './cloud';
import { t, tk } from './i18n';

/** Ranking de XP (veja supabase/migrations/20261219200000_ranking.sql). Entrar é opcional e usa apelido. */

export const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'] as const;
export const CATEGORIES = [
  { id: 'geral', label: tk('Geral') },
  { id: 'linguagens', label: tk('Linguagens') },
  { id: 'matematica', label: tk('Matemática') },
  { id: 'natureza', label: tk('Ciências da Natureza') },
  { id: 'humanas', label: tk('Ciências Humanas') },
  { id: 'redacao', label: tk('Redação') },
] as const;
export type CategoryId = (typeof CATEGORIES)[number]['id'];
export const categoryLabel = (id: string) => {
  const c = CATEGORIES.find((x) => x.id === id);
  return c ? t(c.label) : id;
};

export interface RankingEntry { pos: number; userId: string; nickname: string; state: string; category: string; xp: number; avatar: string; frame: string; photoUrl: string | null; isMe: boolean }
export interface MyRanking { nickname: string; state: string; category: CategoryId; xp: number }

export function nicknameError(n: string): string | null {
  const s = n.trim();
  if (s.length < 2 || s.length > 24) return t('O apelido precisa ter de 2 a 24 letras.');
  if (/@|https?:|www\./i.test(s)) return t('Não use e-mail nem link no apelido.');
  return null;
}

export async function myRanking(): Promise<MyRanking | null> {
  const { data: u } = await cloud().auth.getUser();
  if (!u.user) return null;
  const { data, error } = await cloud().from('ranking').select('nickname, state, category, xp').eq('user_id', u.user.id).maybeSingle();
  if (error) {
    if (/ranking|does not exist|schema cache/i.test(error.message)) return null;
    throw cloudError(error);
  }
  return data as MyRanking | null;
}

export async function joinRanking(r: { nickname: string; state: string; category: CategoryId; xp: number; avatar: string; frame: string }): Promise<number> {
  const err = nicknameError(r.nickname);
  if (err) throw new Error(err);
  const { data, error } = await cloud().rpc('join_ranking', { p_nickname: r.nickname.trim(), p_state: r.state, p_category: r.category, p_xp: Math.max(0, Math.floor(r.xp)), p_avatar: r.avatar, p_frame: r.frame });
  if (error) throw cloudError(error);
  return data as number;
}

export async function leaveRanking(): Promise<void> {
  const { error } = await cloud().rpc('leave_ranking');
  if (error) throw cloudError(error);
}

export async function rankingTop(state: string | null, category: string | null): Promise<RankingEntry[]> {
  const { data, error } = await cloud().rpc('ranking_top', { p_state: state, p_category: category, p_limit: 100 });
  if (error) throw cloudError(error);
  const rows = data as { pos: number; user_id: string; nickname: string; state: string; category: string; xp: number; avatar: string; frame: string; photo_path: string | null; is_me: boolean }[];
  const paths = rows.map((r) => r.photo_path).filter((p): p is string => !!p);
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await cloud().storage.from('fotos').createSignedUrls(paths, 3600);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }
  return rows.map((r) => ({ pos: Number(r.pos), userId: r.user_id, nickname: r.nickname, state: r.state, category: r.category, xp: r.xp, avatar: r.avatar, frame: r.frame, photoUrl: r.photo_path ? urls.get(r.photo_path) ?? null : null, isMe: r.is_me }));
}

/** Para as notificações: sua posição no ranking geral (top 100) e quem está logo acima. Sem fotos, mais leve. */
export async function myRankingPosition(): Promise<{ pos: number | null; above: string | null }> {
  const { data, error } = await cloud().rpc('ranking_top', { p_state: null, p_category: null, p_limit: 100 });
  if (error) throw cloudError(error);
  const rows = (data ?? []) as { pos: number; nickname: string; is_me: boolean }[];
  const i = rows.findIndex((r) => r.is_me);
  if (i < 0) return { pos: null, above: null };
  return { pos: rows[i]!.pos, above: i > 0 ? rows[i - 1]!.nickname : null };
}
