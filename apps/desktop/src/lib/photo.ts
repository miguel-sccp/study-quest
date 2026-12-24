import { useQuery, useQueryClient } from '@tanstack/react-query';
import { cloud, cloudConfigured, cloudError, useSession } from './cloud';
import { t, tk } from './i18n';

/**
 * Foto de perfil com moderação (veja supabase/migrations/20261219100000_foto_e_molduras.sql).
 * A foto é reduzida para 256 px em JPEG aqui no aparelho (isso também tira localização e outros dados da câmera),
 * enviada para o bucket privado "fotos" e fica escondida até a IA de moderação aprovar ou recusar (decisão só da IA).
 */

export type PhotoStatus = 'pendente' | 'aprovada' | 'recusada';
export interface MyPhoto { status: PhotoStatus; url: string | null }
export interface PendingPhoto { userId: string; url: string | null; reports: number; updatedAt: string; flagged: boolean; reasons: Record<ReportReason, number> }
export type ReportReason = 'nudez' | 'nazismo' | 'racismo' | 'outro';
/** O id vai para o servidor; o rótulo é marcado com tk(): na tela, t(r.label). */
export const REPORT_REASONS: { id: ReportReason; label: string }[] = [
  { id: 'nudez', label: tk('Nudez') },
  { id: 'nazismo', label: tk('Nazismo') },
  { id: 'racismo', label: tk('Racismo') },
  { id: 'outro', label: tk('Outro motivo') },
];

const BUCKET = 'fotos';
const SIZE = 256;
const URL_SECONDS = 60 * 60;
const missingTable = (m: string) => /profile_photos|does not exist|schema cache|is_moderator|user_badges/i.test(m);

const PHOTO_ERRORS: [RegExp, string][] = [
  [/login/, tk('Entre na sua conta antes de enviar a foto.')],
  [/not_moderator/, tk('Só moderadores podem fazer isso.')],
];
function photoError(e: { message: string }): Error {
  for (const [re, text] of PHOTO_ERRORS) if (re.test(e.message)) return new Error(t(text));
  return cloudError(e);
}

async function signed(path: string): Promise<string | null> {
  const { data } = await cloud().storage.from(BUCKET).createSignedUrl(path, URL_SECONDS);
  return data?.signedUrl ?? null;
}

/** Reduz para um quadrado de 256 px (corte no centro) em JPEG. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error(t('Escolha uma imagem.'));
  if (file.size > 15 * 1024 * 1024) throw new Error(t('Imagem grande demais (máximo 15 MB).'));
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(t('Não foi possível ler a imagem.'));
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
  if (!blob) throw new Error(t('Não foi possível preparar a imagem.'));
  return blob;
}

export async function uploadProfilePhoto(file: File): Promise<void> {
  const { data: u } = await cloud().auth.getUser();
  if (!u.user) throw new Error(t('Entre na sua conta antes de enviar a foto.'));
  const blob = await shrinkPhoto(file);
  const path = `${u.user.id}/foto.jpg`;
  const up = await cloud().storage.from(BUCKET).upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '60' });
  if (up.error) throw photoError(up.error);
  const { error } = await cloud().rpc('submit_profile_photo');
  if (error) throw photoError(error);
  // A IA de moderação decide na hora; se falhar, a foto continua pendente (escondida).
  await cloud().functions.invoke('moderar-foto', { body: {} }).catch(() => undefined);
}

/** Foto ainda pendente (a IA falhou da outra vez): pede para a IA decidir de novo e devolve o status novo. */
async function retryModeration(current: PhotoStatus): Promise<PhotoStatus> {
  const r = await cloud().functions.invoke('moderar-foto', { body: {} }).catch(() => null);
  const status = (r?.data as { status?: string } | null)?.status;
  return status === 'aprovada' || status === 'recusada' ? status : current;
}

export async function removeProfilePhoto(): Promise<void> {
  const { data: u } = await cloud().auth.getUser();
  if (!u.user) return;
  const { error } = await cloud().rpc('remove_profile_photo');
  if (error) throw photoError(error);
  await cloud().storage.from(BUCKET).remove([`${u.user.id}/foto.jpg`]);
}

export function useMyPhoto() {
  const { session } = useSession();
  return useQuery({
    queryKey: ['photo', 'mine', session?.user.id],
    enabled: cloudConfigured && !!session,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<MyPhoto | null> => {
      const { data, error } = await cloud().from('profile_photos').select('path, status').eq('user_id', session!.user.id).maybeSingle();
      if (error) {
        if (missingTable(error.message)) return null;
        throw cloudError(error);
      }
      let row = data as { path: string; status: PhotoStatus } | null;
      if (row?.status === 'pendente') row = { ...row, status: await retryModeration(row.status) };
      return row ? { status: row.status, url: await signed(row.path) } : null;
    },
  });
}

/** Fotos aprovadas de uma lista de contas (ex.: alunos de uma turma). */
export async function approvedPhotos(userIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!userIds.length) return out;
  const { data, error } = await cloud().from('profile_photos').select('user_id, path').in('user_id', userIds).eq('status', 'aprovada');
  if (error) return out;
  for (const r of data as { user_id: string; path: string }[]) {
    const url = await signed(r.path);
    if (url) out.set(r.user_id, url);
  }
  return out;
}

export async function reportPhoto(userId: string, reason: ReportReason): Promise<void> {
  const { error } = await cloud().rpc('report_profile_photo', { p_user: userId, p_reason: reason });
  if (error) throw photoError(error);
}

export function useIsModerator() {
  const { session } = useSession();
  return useQuery({
    queryKey: ['moderator', session?.user.id],
    enabled: cloudConfigured && !!session,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await cloud().rpc('is_moderator');
      return !error && data === true;
    },
  });
}

/** Fila do dono: fotos denunciadas (10 denúncias graves) primeiro, depois as que a IA não conseguiu decidir. */
export async function listPendingPhotos(): Promise<PendingPhoto[]> {
  const { data, error } = await cloud().from('profile_photos').select('user_id, path, reports, updated_at, flagged').eq('status', 'pendente').order('flagged', { ascending: false }).order('updated_at');
  if (error) throw photoError(error);
  const counts = await cloud().rpc('photo_report_counts');
  const byUser = new Map<string, Record<ReportReason, number>>();
  for (const c of (counts.data ?? []) as { photo_user: string; nudez: number; nazismo: number; racismo: number; outro: number }[]) {
    byUser.set(c.photo_user, { nudez: Number(c.nudez), nazismo: Number(c.nazismo), racismo: Number(c.racismo), outro: Number(c.outro) });
  }
  const rows = data as { user_id: string; path: string; reports: number; updated_at: string; flagged: boolean }[];
  return Promise.all(rows.map(async (r) => ({
    userId: r.user_id, url: await signed(r.path), reports: r.reports, updatedAt: r.updated_at, flagged: r.flagged,
    reasons: byUser.get(r.user_id) ?? { nudez: 0, nazismo: 0, racismo: 0, outro: 0 },
  })));
}

export async function moderatePhoto(userId: string, status: 'aprovada' | 'recusada'): Promise<void> {
  const { error } = await cloud().rpc('moderate_profile_photo', { p_user: userId, p_status: status });
  if (error) throw photoError(error);
}

/** Marcas ganhas no servidor: 'testador' e 'desde_inicio' (as duas liberam a moldura explosiva). */
export function useBadges() {
  const { session } = useSession();
  return useQuery({
    queryKey: ['badges', session?.user.id],
    enabled: cloudConfigured && !!session,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await cloud().from('user_badges').select('badge');
      if (error) return [];
      return (data as { badge: string }[]).map((r) => r.badge);
    },
  });
}

export function useRefreshPhoto() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['photo'] });
}
