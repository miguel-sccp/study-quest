import { cloud, cloudError } from './cloud';
import { openLink } from './openLink';
import { t } from './i18n';
import { isTauri } from '../platform/env';

/**
 * Arquivo na entrega do trabalho (supabase/migrations/20270102010000_arquivo_no_trabalho.sql).
 * Só o aluno e o professor da turma abrem. Foto é redesenhada antes de enviar, para não levar a localização do celular.
 */
const BUCKET = 'entregas';
export const WORK_FILE_MAX = 10 * 1024 * 1024;
export const WORK_FILE_ACCEPT = '.pdf,.docx,image/jpeg,image/png';
const TYPES: Record<string, string> = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

/** Tipo pelo final do nome (o navegador às vezes não informa). null = não aceito. */
export const workFileType = (name: string) => TYPES[/\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? ''] ?? null;

/** Nome que o servidor aceita: sem acento, sem barra e curto, com o final do arquivo mantido. */
export function safeWorkName(name: string): string {
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';
  const base = name.slice(0, name.length - (ext ? ext.length + 1 : 0)).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'trabalho';
  return ext ? `${base}.${ext}` : base;
}

/** Por que o arquivo não pode ir (ou null se pode). */
export function workFileProblem(f: { name: string; size: number }): string | null {
  if (!workFileType(f.name)) return t('Envie PDF, Word (.docx) ou foto (JPG ou PNG).');
  if (f.size > WORK_FILE_MAX) return t('Arquivo grande demais (máximo 10 MB).');
  return null;
}

async function cleanImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(t('Não foi possível abrir a foto.'));
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.88));
  if (!blob) throw new Error(t('Não foi possível abrir a foto.'));
  return blob;
}

/** Envia (ou troca) o arquivo do aluno nessa atividade. O novo sobe primeiro; só depois o antigo sai. */
export async function sendWorkFile(activityId: string, file: File): Promise<void> {
  const problem = workFileProblem(file);
  if (problem) throw new Error(problem);
  const { data: u } = await cloud().auth.getUser();
  if (!u.user) throw new Error(t('Entre na sua conta para entregar.'));
  const image = workFileType(file.name)!.startsWith('image/');
  const body = image ? await cleanImage(file) : file;
  const name = image ? safeWorkName(file.name).replace(/\.\w+$/, '.jpg') : safeWorkName(file.name);
  const folder = `${activityId}/${u.user.id}`;
  const store = cloud().storage.from(BUCKET);
  const old = (await store.list(folder)).data ?? [];
  const path = `${Date.now()}-${name}`;
  const up = await store.upload(`${folder}/${path}`, body, { contentType: image ? 'image/jpeg' : workFileType(file.name)! });
  if (up.error) throw cloudError(up.error);
  if (old.length) await store.remove(old.map((o) => `${folder}/${o.name}`));
}

export interface WorkFile { name: string; path: string }
/** O arquivo entregue por um aluno (null = só texto, ou servidor sem essa função ainda). */
export async function workFileOf(activityId: string, userId: string): Promise<WorkFile | null> {
  const folder = `${activityId}/${userId}`;
  const { data } = await cloud().storage.from(BUCKET).list(folder, { limit: 10, sortBy: { column: 'created_at', order: 'desc' } });
  const f = data?.[0];
  return f ? { name: f.name.replace(/^\d+-/, ''), path: `${folder}/${f.name}` } : null;
}

/** Apaga todos os arquivos que o aluno já entregou (antes de apagar a conta). */
export async function removeMyWorkFiles(): Promise<void> {
  const { data } = await cloud().rpc('my_work_files');
  const names = (data ?? []) as string[];
  if (names.length) await cloud().storage.from(BUCKET).remove(names);
}

/** Apaga os arquivos entregues numa atividade (ou na turma toda). O professor chama antes de apagar a atividade ou a turma. */
export async function removeClassWorkFiles(classId: string, activityId?: string): Promise<void> {
  const { data } = await cloud().rpc('class_work_files', { p_class: classId, p_activity: activityId ?? null });
  const names = (data ?? []) as string[];
  if (names.length) await cloud().storage.from(BUCKET).remove(names);
}

/** Endereço que abre o arquivo por 10 minutos. */
export async function workFileUrl(f: WorkFile): Promise<string> {
  const { data, error } = await cloud().storage.from(BUCKET).createSignedUrl(f.path, 600, { download: f.name });
  if (error || !data) throw cloudError(error ?? { message: 'arquivo' });
  return data.signedUrl;
}

/** No navegador, abrir uma aba depois de esperar o servidor é bloqueado: o endereço já baixa o arquivo sem sair da página. */
export async function openWorkFile(f: WorkFile): Promise<void> {
  const url = await workFileUrl(f);
  if (isTauri) await openLink(url);
  else location.assign(url);
}
