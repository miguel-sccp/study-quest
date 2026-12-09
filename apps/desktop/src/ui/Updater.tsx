import { useEffect, useState } from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import { isMobile, isTauri as inTauri } from '../platform/env';

/** The updater plugin only exists in the desktop build. */
const isTauri = inTauri && !isMobile;
import { Button, Card, SectionTitle } from './kit';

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

export async function checkForUpdate(): Promise<void> {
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
  const mb = (n: number) => (n / 1_048_576).toFixed(1).replace('.', ',');
  return s.total ? `Baixando… ${Math.round((s.done / s.total) * 100)}% (${mb(s.done)} de ${mb(s.total)} MB)` : `Baixando… ${mb(s.done)} MB`;
}

/** Checks once at startup; shows a bar at the top only when a new version exists. */
export function UpdateBanner() {
  const s = useUpdateState();
  const [hidden, setHidden] = useState(false);
  useEffect(() => { const t = setTimeout(() => void checkForUpdate(), 3000); return () => clearTimeout(t); }, []);
  if (hidden || (s.s !== 'available' && s.s !== 'downloading')) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 border-b border-brand-500/30 bg-brand-500/10 px-6 py-2.5 text-sm">
      <Download className="size-4 text-brand-300" />
      <span className="flex-1">
        {s.s === 'downloading' ? progressText(s) : <>Nova versão <b>{s.update.version}</b> disponível. Seus dados e configurações são mantidos.</>}
      </span>
      {s.s === 'available' && (
        <>
          <Button size="sm" onClick={() => void installUpdate()}>Atualizar agora</Button>
          <button aria-label="Lembrar depois" onClick={() => setHidden(true)} className="rounded-lg p-1 text-ink-400 hover:bg-ink-700"><X className="size-4" /></button>
        </>
      )}
    </div>
  );
}

export function UpdateSettings() {
  const s = useUpdateState();
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    if (isTauri) void import('@tauri-apps/api/app').then((m) => m.getVersion()).then(setVersion).catch(() => undefined);
  }, []);
  if (!isTauri) return null;
  return (
    <section>
      <SectionTitle><span className="flex items-center gap-2"><RefreshCw className="size-4" /> Atualizações</span></SectionTitle>
      <Card className="space-y-3">
        <p className="text-sm text-ink-300">
          Versão instalada: <b>{version ?? '…'}</b>. O app procura versões novas ao abrir; a atualização baixa e instala sozinha e mantém todos os seus dados.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {s.s === 'available' ? (
            <Button onClick={() => void installUpdate()}><Download className="size-4" /> Instalar versão {s.update.version}</Button>
          ) : (
            <Button variant="secondary" loading={s.s === 'checking'} disabled={s.s === 'downloading'} onClick={() => void checkForUpdate()}>
              <RefreshCw className="size-4" /> Verificar atualizações
            </Button>
          )}
          <span className="text-sm text-ink-400">
            {s.s === 'none' && 'Você já está na versão mais nova.'}
            {s.s === 'downloading' && progressText(s)}
            {s.s === 'error' && `Não foi possível verificar agora (${s.message}).`}
          </span>
        </div>
      </Card>
    </section>
  );
}
