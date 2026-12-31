import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { checkPackage, packTrack, SHARED_TRACK_MAX_CHARS, type SharedTrackPackage, type TrackTree } from '@sq/core';
import { CLOUD_KEY, CLOUD_URL } from '../cloud-config';
import { SITE_URL } from '../platform/env';
import { RECOVERY_PARAM, type RecoveryLink } from './recovery';
import { t, tk } from './i18n';

/**
 * Turmas (contas e trilhas compartilhadas) no Supabase.
 * Vão para o servidor: e-mail, nome de exibição, turmas, as trilhas que o dono publica e
 * uma cópia do progresso da própria conta (lib/sync.ts).
 */

export const cloudConfigured = !!CLOUD_URL && !!CLOUD_KEY;

let client: SupabaseClient | null = null;
export function cloud(): SupabaseClient {
  if (!cloudConfigured) throw new Error(t('As turmas ainda não foram configuradas nesta versão do app.'));
  client ??= createClient(CLOUD_URL, CLOUD_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  return client;
}

export function useSession(): { session: Session | null; loading: boolean } {
  const [state, setState] = useState<{ session: Session | null; loading: boolean }>({ session: null, loading: cloudConfigured });
  useEffect(() => {
    if (!cloudConfigured) return;
    const c = cloud();
    c.auth.getSession().then(({ data }) => setState({ session: data.session, loading: false }));
    const { data } = c.auth.onAuthStateChange((_e, session) => setState({ session, loading: false }));
    return () => data.subscription.unsubscribe();
  }, []);
  return state;
}

// ── Erros em português ───────────────────────────────────────────────────────
const MESSAGES: [RegExp, string][] = [
  [/invalid login credentials/i, tk('E-mail ou senha incorretos.')],
  [/email not confirmed/i, tk('Confirme seu e-mail pelo link que enviamos antes de entrar.')],
  [/user already registered/i, tk('Já existe uma conta com este e-mail. Use "Entrar".')],
  [/password should be at least/i, tk('A senha precisa ter pelo menos 6 caracteres.')],
  [/only request this after/i, tk('Você acabou de pedir um e-mail. Espere um minuto e tente de novo.')],
  [/email rate limit/i, tk('Muitos e-mails foram pedidos agora. Tente de novo daqui a uma hora.')],
  [/email address.*not authorized|error sending .*email/i, tk('Não conseguimos mandar o e-mail agora. Tente de novo mais tarde.')],
  [/different from the old password/i, tk('A senha nova precisa ser diferente da antiga.')],
  [/known to be weak/i, tk('Essa senha é fácil de adivinhar. Escolha outra.')],
  [/invalid or has expired|expired or is invalid|auth session missing/i, tk('Este link não vale mais. Peça outro.')],
  [/rate limit|too many/i, tk('Muitas tentativas seguidas. Espere alguns minutos e tente de novo.')],
  [/class_not_found/i, tk('Nenhuma turma com esse código. Confira as letras e números.')],
  [/too_many_classes/i, tk('Você chegou ao limite de turmas.')],
  [/free_class_limit/i, tk('Você chegou ao limite de turmas do plano grátis. Com o plano Professor, são até 1.000 turmas.')],
  [/class_full/i, tk('Essa turma está cheia. Peça ao professor para assinar o plano Professor.')],
  // No cadastro, o servidor recusa nome ofensivo com este erro genérico (a biblioteca do app não recebe o texto do banco).
  [/database error saving new user/i, tk('Não deu para criar a conta. Tente com outro nome ou apelido. Se continuar, tente mais tarde.')],
  [/palavras ofensivas/i, tk('Esse nome tem palavras ofensivas. Escolha outro nome ou apelido.')],
  [/failed to fetch|network|load failed/i, tk('Sem conexão com a internet (ou o servidor não respondeu).')],
  [/unable to validate email|invalid.*email/i, tk('E-mail inválido.')],
];
export function cloudError(e: unknown): Error {
  const msg = String((e as { message?: string })?.message ?? e);
  for (const [re, text] of MESSAGES) if (re.test(msg)) return new Error(t(text));
  return new Error(msg);
}
async function run<R extends { error: unknown }>(p: PromiseLike<R>): Promise<R extends { data: infer D } ? D : void> {
  let res: R;
  try {
    res = await p;
  } catch (e) {
    throw cloudError(e);
  }
  if (res.error) throw cloudError(res.error);
  return (res as { data?: unknown }).data as R extends { data: infer D } ? D : void;
}

// ── Conta ───────────────────────────────────────────────────────────────────
export async function signUp(email: string, password: string, displayName: string): Promise<{ needsConfirmation: boolean }> {
  const data = await run(cloud().auth.signUp({ email: email.trim(), password, options: { data: { display_name: displayName.trim() } } }));
  return { needsConfirmation: !data.session };
}
/** Nome de usuário: 3 a 20 letras minúsculas, números, "_" ou ".". */
export const USERNAME_RE = /^[a-z0-9_.]{3,20}$/;
export const normalizeUsername = (u: string) => u.trim().toLowerCase().replace(/^@/, '');
export const isUsernameLogin = (login: string) => !login.includes('@') && USERNAME_RE.test(normalizeUsername(login));

/** Entra com e-mail ou com nome de usuário (o servidor acha o e-mail, que nunca vem para o app). */
export async function signIn(login: string, password: string): Promise<void> {
  if (login.includes('@')) {
    await run(cloud().auth.signInWithPassword({ email: login.trim(), password }));
    return;
  }
  const { data, error } = await cloud().functions.invoke('entrar', { body: { usuario: normalizeUsername(login), senha: password } });
  if (error) {
    let message = t('Não foi possível entrar agora. Tente de novo.');
    try {
      const body = await (error as { context?: Response }).context?.json();
      if (typeof body?.message === 'string') message = body.message;
    } catch {
      /* resposta sem JSON */
    }
    throw new Error(message);
  }
  const tokens = data as { access_token?: string; refresh_token?: string } | null;
  if (!tokens?.access_token || !tokens.refresh_token) throw new Error(t('Não foi possível entrar agora. Tente de novo.'));
  await run(cloud().auth.setSession({ access_token: tokens.access_token, refresh_token: tokens.refresh_token }));
}

// ── Esqueci minha senha ─────────────────────────────────────────────────────
/** Manda o link por e-mail. O servidor não diz se a conta existe, para ninguém descobrir quem tem conta. */
export async function requestPasswordReset(email: string): Promise<void> {
  await run(cloud().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${SITE_URL}app/?${RECOVERY_PARAM}=1` }));
}
/**
 * Usa o link do e-mail numa sessão à parte: não mexe em quem já está na conta neste navegador e nada fica guardado.
 * Ao salvar, o servidor desconecta os outros aparelhos. Devolve o e-mail da conta.
 */
export function openRecovery(link: RecoveryLink): { save(password: string): Promise<string> } {
  const auth = createClient(CLOUD_URL, CLOUD_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'sq-nova-senha' },
  }).auth;
  let opened = false;
  return {
    async save(password) {
      if (!opened) {
        if (link.kind === 'session') await run(auth.setSession({ access_token: link.accessToken, refresh_token: link.refreshToken }));
        else await run(auth.verifyOtp({ token_hash: link.tokenHash, type: 'recovery' }));
        opened = true;
      }
      const { user } = await run(auth.updateUser({ password }));
      await auth.signOut({ scope: 'local' }).catch(() => {});
      return user?.email ?? '';
    },
  };
}

export async function getMyUsername(): Promise<string | null> {
  const data = await run(cloud().rpc('my_username'));
  return (data as string | null) || null;
}
const USERNAME_ERRORS: Record<string, string> = {
  invalido: tk('Use de 3 a 20 letras minúsculas, números, "_" ou ".", sem espaço nem acento.'),
  em_uso: tk('Esse nome de usuário já está em uso. Escolha outro.'),
  ofensivo: tk('Esse nome tem palavras ofensivas. Escolha outro.'),
  login: tk('Entre na sua conta antes de escolher o nome de usuário.'),
};
export async function setMyUsername(username: string): Promise<void> {
  const res = (await run(cloud().rpc('set_my_username', { p_username: normalizeUsername(username) }))) as string;
  if (res !== 'ok') {
    const known = USERNAME_ERRORS[res];
    throw new Error(known ? t(known) : t('Não foi possível salvar o nome de usuário.'));
  }
}
/** Esquece o Premium guardado no aparelho (ao sair da conta). */
function forgetPremium() {
  try {
    localStorage.removeItem('sq-premium');
    window.dispatchEvent(new Event('sq-premium-change'));
  } catch {
    /* storage unavailable */
  }
}
export async function signOut(): Promise<void> {
  await run(cloud().auth.signOut());
  forgetPremium();
}
export async function deleteAccount(): Promise<void> {
  await run(cloud().rpc('delete_my_account'));
  await cloud().auth.signOut().catch(() => {});
  forgetPremium();
}
export async function myProfile(): Promise<{ id: string; displayName: string }> {
  const { data: u } = await cloud().auth.getUser();
  const rows = await run(cloud().from('profiles').select('id, display_name').eq('id', u.user!.id));
  const r = (rows as { id: string; display_name: string }[])[0];
  return { id: u.user!.id, displayName: r?.display_name ?? '' };
}

// ── Turmas ──────────────────────────────────────────────────────────────────
export interface CloudClass {
  id: string;
  name: string;
  code: string | null; // só o dono vê o código
  ownerId: string;
  ownerName: string;
  mine: boolean;
  memberCount: number;
}
export interface CloudTrack {
  id: string;
  classId: string;
  title: string;
  version: number;
  updatedAt: string;
}
export interface CloudMember {
  userId: string;
  name: string;
  joinedAt: string;
}

export async function listClasses(): Promise<CloudClass[]> {
  const { data: u } = await cloud().auth.getUser();
  const me = u.user?.id;
  const rows = (await run(
    cloud().from('classes').select('id, name, code, owner_id, created_at, owner:profiles!classes_owner_id_fkey(display_name)').order('created_at'),
  )) as unknown as { id: string; name: string; code: string; owner_id: string; owner: { display_name: string } | null }[];
  const owned = rows.filter((r) => r.owner_id === me).map((r) => r.id);
  const members = owned.length
    ? ((await run(cloud().from('class_members').select('class_id').in('class_id', owned))) as { class_id: string }[])
    : [];
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    code: r.owner_id === me ? r.code : null,
    ownerId: r.owner_id,
    ownerName: r.owner?.display_name ?? '',
    mine: r.owner_id === me,
    memberCount: members.filter((m) => m.class_id === r.id).length,
  }));
}
export async function createClass(name: string): Promise<CloudClass> {
  const r = (await run(cloud().rpc('create_class', { class_name: name }))) as { id: string; name: string; code: string; owner_id: string };
  return { id: r.id, name: r.name, code: r.code, ownerId: r.owner_id, ownerName: '', mine: true, memberCount: 0 };
}
export async function joinClass(code: string): Promise<{ id: string; name: string }> {
  const rows = (await run(cloud().rpc('join_class', { class_code: code.replace(/[\s-]/g, '') }))) as { id: string; name: string }[];
  return rows[0]!;
}
export async function leaveClass(classId: string): Promise<void> {
  const { data: u } = await cloud().auth.getUser();
  await run(cloud().from('class_members').delete().eq('class_id', classId).eq('user_id', u.user!.id));
}
export async function deleteClass(classId: string): Promise<void> {
  await run(cloud().from('classes').delete().eq('id', classId));
}
export async function listMembers(classId: string): Promise<CloudMember[]> {
  const rows = (await run(
    cloud().from('class_members').select('user_id, joined_at, profile:profiles(display_name)').eq('class_id', classId).order('joined_at'),
  )) as unknown as { user_id: string; joined_at: string; profile: { display_name: string } | null }[];
  return rows.map((r) => ({ userId: r.user_id, name: r.profile?.display_name ?? t('Aluno'), joinedAt: r.joined_at }));
}
export async function removeMember(classId: string, userId: string): Promise<void> {
  await run(cloud().from('class_members').delete().eq('class_id', classId).eq('user_id', userId));
}

// ── Trilhas publicadas ─────────────────────────────────────────────────────
export async function listClassTracks(classIds: string[]): Promise<CloudTrack[]> {
  if (!classIds.length) return [];
  const rows = (await run(
    cloud().from('class_tracks').select('id, class_id, title, version, updated_at').in('class_id', classIds).order('updated_at', { ascending: false }),
  )) as { id: string; class_id: string; title: string; version: number; updated_at: string }[];
  return rows.map((r) => ({ id: r.id, classId: r.class_id, title: r.title, version: r.version, updatedAt: r.updated_at }));
}

/** Publishes a local track in a class, or updates the publication `existingId`. */
export async function publishTrack(classId: string, tree: TrackTree, existingId?: string): Promise<string> {
  const pkg = packTrack(tree);
  if (JSON.stringify(pkg).length > SHARED_TRACK_MAX_CHARS) throw new Error(t('Esta trilha é grande demais para publicar (limite de 4 MB de texto).'));
  if (existingId) {
    const cur = (await run(cloud().from('class_tracks').select('version').eq('id', existingId))) as { version: number }[];
    await run(
      cloud().from('class_tracks').update({ title: tree.track.title, package: pkg, version: (cur[0]?.version ?? 0) + 1, updated_at: new Date().toISOString() }).eq('id', existingId),
    );
    return existingId;
  }
  const { data: u } = await cloud().auth.getUser();
  const rows = (await run(cloud().from('class_tracks').insert({ class_id: classId, title: tree.track.title, package: pkg, published_by: u.user!.id }).select('id'))) as { id: string }[];
  return rows[0]!.id;
}
export async function unpublishTrack(id: string): Promise<void> {
  await run(cloud().from('class_tracks').delete().eq('id', id));
}
export async function downloadTrack(id: string): Promise<{ pkg: SharedTrackPackage; version: number }> {
  const rows = (await run(cloud().from('class_tracks').select('package, version').eq('id', id))) as { package: unknown; version: number }[];
  if (!rows[0]) throw new Error(t('Esta trilha não está mais disponível na turma.'));
  return { pkg: checkPackage(rows[0].package), version: rows[0].version };
}
