import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import { isMobile, isTauri as inTauri } from '../platform/env';

/** The updater plugin only exists in the desktop build; Android uses the APK flow below. */
const isTauri = inTauri && !isMobile;
const isAndroidApp = inTauri && isMobile;
import { Button, Card, SectionTitle } from './kit';
import { fmtNum, t } from '../lib/i18n';

/** Frase já traduzida com partes em JSX no lugar de {nome} (ex.: {versao} vira um <b>). */
function rich(text: string, parts: Record<string, ReactNode>) {
  return text.split(/(\{\w+\})/).map((s, i) => {
    const k = /^\{(\w+)\}$/.exec(s)?.[1];
    return k && k in parts ? <Fragment key={i}>{parts[k]}</Fragment> : s;
  });
}

type Update = Awaited<ReturnType<typeof import('@tauri-apps/plugin-updater').check>>;
type State =
  | { s: 'idle' | 'checking' | 'none' }
  | { s: 'available'; update: NonNullable<Update> }
  | { s: 'downloading'; update: NonNullable<Update>; done: number; total: number | null }
  | { s: 'error'; message: string };

/** One shared state for the banner and the settings section. */
let current: State = { s: 'idle' };
const listeners = new Set<(s: State) => void>();
const set = (s: State) => { current = s; listeners.forEach((l) => l(s)); };

// ── Android: o app avisa e baixa o APK novo; o instalador do Android pede um toque em "Atualizar" ──
interface ApkUpdate { version: string; url: string; notes: string }
type MobileState = { s: 'idle' | 'checking' | 'none' | 'opened' } | { s: 'available'; update: ApkUpdate } | { s: 'error'; message: string };
let mobile: MobileState = { s: 'idle' };
const mobileListeners = new Set<(s: MobileState) => void>();
const setMobile = (s: MobileState) => { mobile = s; mobileListeners.forEach((l) => l(s)); };
function useMobileState(): MobileState {
  const [s, setS] = useState(mobile);
  useEffect(() => { mobileListeners.add(setS); return () => void mobileListeners.delete(setS); }, []);
  return s;
}
async function checkApk(): Promise<void> {
  if (!isAndroidApp || mobile.s === 'checking') return;
  setMobile({ s: 'checking' });
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    const update = await invoke<ApkUpdate | null>('mobile_update_check');
    setMobile(update ? { s: 'available', update } : { s: 'none' });
  } catch (e) {
    setMobile({ s: 'error', message: String((e as Error)?.message ?? e) });
  }
}
/** Opens the APK link: Android downloads it and, on tapping the download, asks "Atualizar?". */
async function openApk(update: ApkUpdate): Promise<void> {
  try {
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(update.url);
    setMobile({ s: 'opened' });
  } catch (e) {
    setMobile({ s: 'error', message: String((e as Error)?.message ?? e) });
  }
}

export async function checkForUpdate(): Promise<void> {
  if (isAndroidApp) return checkApk();
  if (!isTauri || current.s === 'checking' || current.s === 'downloading') return;
  set({ s: 'checking' });
  try {
    const { check } = await import('@tauri-apps/plugin-updater');
    const update = await check();
    set(update ? { s: 'available', update } : { s: 'none' });
  } catch (e) {
    set({ s: 'error', message: String((e as Error)?.message ?? e) });
  }
}

/** Downloads the signed installer, installs it (keeping all data) and restarts the app. */
export async function installUpdate(): Promise<void> {
  if (current.s !== 'available') return;
  const update = current.update;
  let done = 0;
  let total: number | null = null;
  set({ s: 'downloading', update, done, total });
  try {
    await update.downloadAndInstall((ev) => {
      if (ev.event === 'Started') total = ev.data.contentLength ?? null;
      else if (ev.event === 'Progress') done += ev.data.chunkLength;
      set({ s: 'downloading', update, done, total });
    });
    const { relaunch } = await import('@tauri-apps/plugin-process');
    await relaunch();
  } catch (e) {
    set({ s: 'error', message: String((e as Error)?.message ?? e) });
  }
}

function useUpdateState(): State {
  const [s, setS] = useState(current);
  useEffect(() => { listeners.add(setS); return () => void listeners.delete(setS); }, []);
  return s;
}

function progressText(s: Extract<State, { s: 'downloading' }>) {
  const mb = (n: number) => fmtNum(n / 1_048_576, { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: false });
  return s.total
    ? t('Baixando… {pct}% ({feito} de {total} MB)', { pct: Math.round((s.done / s.total) * 100), feito: mb(s.done), total: mb(s.total) })
    : t('Baixando… {feito} MB', { feito: mb(s.done) });
}

/** Checks once at startup; shows a bar at the top only when a new version exists. */
export function UpdateBanner() {
  return isAndroidApp ? <ApkBanner /> : <DesktopBanner />;
}

function ApkBanner() {
  const s = useMobileState();
  const [hidden, setHidden] = useState(false);
  useEffect(() => { const timer = setTimeout(() => void checkApk(), 3000); return () => clearTimeout(timer); }, []);
  if (hidden || (s.s !== 'available' && s.s !== 'opened')) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 border-b border-brand-500/30 bg-brand-500/10 px-4 py-2.5 text-sm">
      <Download className="size-4 text-brand-300" />
      <span className="flex-1">
        {s.s === 'available'
          ? rich(t('Nova versão {versao} disponível. Seus dados são mantidos.'), { versao: <b>{s.update.version}</b> })
          : rich(t('Baixando… Quando terminar, toque no download e depois em {atualizar}. Seus dados são mantidos.'), { atualizar: <b>{t('Atualizar')}</b> })}
      </span>
      {s.s === 'available' && <Button size="sm" onClick={() => void openApk(s.update)}>{t('Atualizar')}</Button>}
      <button aria-label={t('Fechar')} onClick={() => setHidden(true)} className="rounded-lg p-1 text-ink-400 hover:bg-ink-700"><X className="size-4" /></button>
    </div>
  );
}

function DesktopBanner() {
  const s = useUpdateState();
  const [hidden, setHidden] = useState(false);
  useEffect(() => { const timer = setTimeout(() => void checkForUpdate(), 3000); return () => clearTimeout(timer); }, []);
  if (hidden || (s.s !== 'available' && s.s !== 'downloading')) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 border-b border-brand-500/30 bg-brand-500/10 px-6 py-2.5 text-sm">
      <Download className="size-4 text-brand-300" />
      <span className="flex-1">
        {s.s === 'downloading' ? progressText(s) : rich(t('Nova versão {versao} disponível. Seus dados e configurações são mantidos.'), { versao: <b>{s.update.version}</b> })}
      </span>
      {s.s === 'available' && (
        <>
          <Button size="sm" onClick={() => void installUpdate()}>{t('Atualizar agora')}</Button>
          <button aria-label={t('Lembrar depois')} onClick={() => setHidden(true)} className="rounded-lg p-1 text-ink-400 hover:bg-ink-700"><X className="size-4" /></button>
        </>
      )}
    </div>
  );
}

export function UpdateSettings() {
  return isAndroidApp ? <ApkSettings /> : <DesktopSettings />;
}

/** A série 0.2 é a alfa do Study Quest. */
export function versionLabel(v: string): string {
  return /^0\.2\./.test(v) ? t('{versao} alfa', { versao: v }) : v;
}

function ApkSettings() {
  const s = useMobileState();
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => { void import('@tauri-apps/api/app').then((m) => m.getVersion()).then(setVersion).catch(() => undefined); }, []);
  return (
    <section>
      <SectionTitle><span className="flex items-center gap-2"><RefreshCw className="size-4" /> {t('Atualizações')}</span></SectionTitle>
      <Card className="space-y-3">
        <p className="text-sm text-ink-300">
          {rich(t('Versão instalada: {versao}. O app procura versões novas ao abrir. Para atualizar, ele baixa o arquivo novo e o Android pede um toque em "Atualizar"; seus dados são mantidos.'), { versao: <b>{version ? versionLabel(version) : '…'}</b> })}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {s.s === 'available' ? (
            <Button onClick={() => void openApk(s.update)}><Download className="size-4" /> {t('Atualizar para {versao}', { versao: s.update.version })}</Button>
          ) : (
            <Button variant="secondary" loading={s.s === 'checking'} onClick={() => void checkApk()}><RefreshCw className="size-4" /> {t('Verificar atualizações')}</Button>
          )}
          <span className="text-sm text-ink-400">
            {s.s === 'none' && t('Você já está na versão mais nova.')}
            {s.s === 'opened' && t('Baixando. Toque no download quando terminar.')}
            {s.s === 'error' && t('Não foi possível verificar agora ({erro}).', { erro: s.message })}
          </span>
        </div>
      </Card>
    </section>
  );
}

/** Versão web: não tem número de versão próprio, então mostra quando foi atualizada. */
function WebVersionInfo() {
  const build = import.meta.env.VITE_WEB_BUILD as string | undefined;
  return (
    <section>
      <SectionTitle><span className="flex items-center gap-2"><RefreshCw className="size-4" /> {t('Versão')}</span></SectionTitle>
      <Card className="space-y-2">
        <p className="text-sm text-ink-300">
          {build ? rich(t('Versão web atualizada em {data}.'), { data: <b>{build}</b> }) : t('Versão web (em desenvolvimento).')} {t('Ela se atualiza sozinha: se parecer antiga, recarregue a página.')}
        </p>
      </Card>
    </section>
  );
}

function DesktopSettings() {
  const s = useUpdateState();
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    if (isTauri) void import('@tauri-apps/api/app').then((m) => m.getVersion()).then(setVersion).catch(() => undefined);
  }, []);
  if (!isTauri) return <WebVersionInfo />;
  return (
    <section>
      <SectionTitle><span className="flex items-center gap-2"><RefreshCw className="size-4" /> {t('Atualizações')}</span></SectionTitle>
      <Card className="space-y-3">
        <p className="text-sm text-ink-300">
          {rich(t('Versão instalada: {versao}. O app procura versões novas ao abrir; a atualização baixa e instala sozinha e mantém todos os seus dados.'), { versao: <b>{version ? versionLabel(version) : '…'}</b> })}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {s.s === 'available' ? (
            <Button onClick={() => void installUpdate()}><Download className="size-4" /> {t('Instalar versão {versao}', { versao: s.update.version })}</Button>
          ) : (
            <Button variant="secondary" loading={s.s === 'checking'} disabled={s.s === 'downloading'} onClick={() => void checkForUpdate()}>
              <RefreshCw className="size-4" /> {t('Verificar atualizações')}
            </Button>
          )}
          <span className="text-sm text-ink-400">
            {s.s === 'none' && t('Você já está na versão mais nova.')}
            {s.s === 'downloading' && progressText(s)}
            {s.s === 'error' && t('Não foi possível verificar agora ({erro}).', { erro: s.message })}
          </span>
        </div>
      </Card>
    </section>
  );
}
