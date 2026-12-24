import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Repo } from '@sq/core';
import { cloud, cloudError } from './cloud';
import { isTauri } from '../platform/env';
import { t } from './i18n';

/**
 * Progresso pela conta: uma cópia do progresso de cada conta fica na tabela
 * public.progress_sync (cada conta só lê e grava a dela). Ao entrar, o app traz a cópia;
 * depois, manda as mudanças de tempos em tempos e ao sair da janela.
 * Ficam de fora o texto das páginas dos PDFs e as IAs configuradas no aparelho.
 */

export type SyncState = 'idle' | 'syncing' | 'ok' | 'conflict' | 'error';
/** `message` já vem traduzida para a tela; `pulled` diz se o progresso veio da conta (não compare o texto). */
export interface SyncStatus { state: SyncState; message?: string; at?: string; pulled?: boolean }

/** Limite do servidor é 2 MB; deixo uma folga. */
export const SYNC_MAX_CHARS = 1_900_000;

type Backup = Awaited<ReturnType<Repo['exportSync']>>;
interface Marker { lastRemoteAt: string | null; lastHash: string | null }
type Decision = 'push' | 'pull' | 'none' | 'conflict';

/** FNV-1a de 32 bits: só para saber se algo mudou, não é segurança. */
export function hashText(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16) + ':' + s.length;
}

export function isEmptyProgress(b: Pick<Backup, 'tables'>): boolean {
  const n = (t: string) => b.tables[t]?.length ?? 0;
  return n('subject') === 0 && n('xp_event') === 0 && n('attempt') === 0 && n('exam') === 0 && n('mock_exam') === 0;
}

/**
 * Decide o que fazer. Regras:
 * - sem cópia na conta: envia, a não ser que este aparelho esteja vazio;
 * - aparelho vazio (ou nunca sincronizado e vazio): traz da conta;
 * - só a conta mudou desde a última vez: traz; só o aparelho mudou: envia;
 * - os dois mudaram: conflito, a pessoa escolhe qual fica.
 */
export function decide(p: { localHash: string; localEmpty: boolean; remoteAt: string | null; marker: Marker }): Decision {
  const { localHash, localEmpty, remoteAt, marker } = p;
  if (!remoteAt) return localEmpty ? 'none' : 'push';
  if (localEmpty) return remoteAt === marker.lastRemoteAt ? 'none' : 'pull';
  const remoteChanged = remoteAt !== marker.lastRemoteAt;
  const localChanged = localHash !== marker.lastHash;
  if (remoteChanged && localChanged) return 'conflict';
  if (remoteChanged) return 'pull';
  if (localChanged) return 'push';
  return 'none';
}

// ── estado compartilhado ─────────────────────────────────────────────────────
let status: SyncStatus = { state: 'idle' };
const listeners = new Set<() => void>();
function setStatus(s: SyncStatus) {
  status = s;
  for (const l of listeners) l();
}
export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => status);
}

const markerKey = (userId: string) => `sq-sync:${userId}`;
/** Conta dona do progresso guardado neste aparelho. */
const OWNER_KEY = 'sq-sync-owner';
function readMarker(userId: string): Marker {
  try {
    const m = JSON.parse(localStorage.getItem(markerKey(userId)) ?? 'null');
    if (m && typeof m === 'object') return { lastRemoteAt: m.lastRemoteAt ?? null, lastHash: m.lastHash ?? null };
  } catch { /* ignora */ }
  return { lastRemoteAt: null, lastHash: null };
}
function writeMarker(userId: string, m: Marker) {
  localStorage.setItem(markerKey(userId), JSON.stringify(m));
}

function deviceLabel(): string {
  const ua = navigator.userAgent;
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iOS' : /Mac/i.test(ua) ? 'Mac' : /Windows/i.test(ua) ? 'Windows' : /Linux/i.test(ua) ? 'Linux' : 'Outro';
  return `${isTauri ? 'App' : 'Navegador'} · ${os}`;
}

let running: Promise<SyncStatus> | null = null;

/**
 * Sincroniza agora. `force` resolve um conflito: 'conta' traz a cópia da conta,
 * 'aparelho' envia a deste aparelho.
 */
export function syncNow(repo: Repo, flush: () => Promise<void>, userId: string, force?: 'conta' | 'aparelho'): Promise<SyncStatus> {
  running ??= (async () => {
    setStatus({ ...status, state: 'syncing' });
    try {
      const local = await repo.exportSync();
      const localText = JSON.stringify(local.tables);
      const localHash = hashText(localText);
      const marker = readMarker(userId);
      const { data: remote, error } = await cloud()
        .from('progress_sync').select('data, updated_at').eq('user_id', userId).maybeSingle();
      if (error) throw cloudError(error);
      const remoteAt = (remote?.updated_at as string | undefined) ?? null;
      // Aparelho que já guardou o progresso de outra conta: nunca mistura sozinho.
      const owner = localStorage.getItem(OWNER_KEY);
      if (!force && owner && owner !== userId && !isEmptyProgress(local)) {
        const s: SyncStatus = { state: 'conflict', message: t('Este aparelho tem o progresso de outra conta. Escolha se quer trazer o da sua conta ou guardar o deste aparelho nela.') };
        setStatus(s);
        return s;
      }
      const decision: Decision = force === 'conta' ? (remote ? 'pull' : 'none')
        : force === 'aparelho' ? 'push'
        : decide({ localHash, localEmpty: isEmptyProgress(local), remoteAt, marker });

      if (decision === 'conflict') {
        const s: SyncStatus = { state: 'conflict', message: t('Este aparelho e a sua conta mudaram desde a última vez. Escolha qual progresso fica.') };
        setStatus(s);
        return s;
      }
      if (decision === 'push') {
        const body = JSON.stringify(local);
        if (body.length > SYNC_MAX_CHARS) throw new Error(t('Seu progresso ficou grande demais para salvar na conta. Ele continua salvo neste aparelho.'));
        const { data: saved, error: e2 } = await cloud()
          .from('progress_sync')
          .upsert({ user_id: userId, data: local, schema_version: local.version, device: deviceLabel(), updated_at: new Date().toISOString() })
          .select('updated_at').single();
        if (e2) throw cloudError(e2);
        writeMarker(userId, { lastRemoteAt: saved.updated_at as string, lastHash: localHash });
        localStorage.setItem(OWNER_KEY, userId);
      } else if (decision === 'pull' && remote) {
        await repo.importBackup(remote.data, { onlyTables: Repo.SYNC_TABLES });
        await flush();
        const after = await repo.exportSync();
        writeMarker(userId, { lastRemoteAt: remoteAt, lastHash: hashText(JSON.stringify(after.tables)) });
        localStorage.setItem(OWNER_KEY, userId);
      } else if (remoteAt && marker.lastRemoteAt !== remoteAt) {
        writeMarker(userId, { lastRemoteAt: remoteAt, lastHash: localHash });
      }
      const s: SyncStatus = { state: 'ok', at: new Date().toISOString(), message: decision === 'pull' ? t('Progresso trazido da sua conta.') : decision === 'push' ? t('Progresso salvo na sua conta.') : undefined, ...(decision === 'pull' ? { pulled: true } : {}) };
      setStatus(s);
      return s;
    } catch (e) {
      const msg = String((e as Error)?.message ?? e);
      const s: SyncStatus = { state: 'error', message: /mais nova/.test(msg) ? t('Sua conta tem progresso de uma versão mais nova do app. Atualize o Study Quest neste aparelho.') : msg };
      setStatus(s);
      return s;
    } finally {
      running = null;
    }
  })();
  return running;
}

/**
 * Primeira sincronização ao entrar: espera até alguns segundos para trazer o progresso
 * da conta antes de mostrar o app (assim um aparelho novo não cai no começo do zero).
 */
export function useInitialSync(repo: Repo, flush: () => Promise<void>, userId: string | null, enabled: boolean): boolean {
  // Pronto para ESTA conta: a sessão costuma chegar depois da primeira tela, e quem entra pela
  // tela de login também; sem isso, o app mostrava o "Bem-vindo, informe seu nome" antes de
  // trazer o progresso da conta.
  const [readyFor, setReadyFor] = useState<string | null>(null);
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled || !userId) return;
    let done = false;
    const finish = () => { if (!done) { done = true; setReadyFor(userId); } };
    const timer = setTimeout(finish, 15_000);
    void syncNow(repo, flush, userId).then(async () => { await qc.invalidateQueries(); finish(); });
    return () => { clearTimeout(timer); done = true; };
  }, [repo, flush, userId, enabled, qc]);
  return !enabled || !userId || readyFor === userId;
}

/** Envia as mudanças a cada minuto e quando a janela sai de foco. */
export function useBackgroundSync(repo: Repo, flush: () => Promise<void>, userId: string | null, enabled: boolean) {
  const qc = useQueryClient();
  const last = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!enabled || !userId) return;
    const tick = async () => {
      if (status.state === 'conflict') return;
      const s = await syncNow(repo, flush, userId);
      if (s.pulled && s.at !== last.current) {
        last.current = s.at;
        await qc.invalidateQueries();
      }
    };
    const id = setInterval(() => void tick(), 60_000);
    const onHide = () => { if (document.visibilityState === 'hidden') void tick(); };
    document.addEventListener('visibilitychange', onHide);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onHide); };
  }, [repo, flush, userId, enabled, qc]);
}
