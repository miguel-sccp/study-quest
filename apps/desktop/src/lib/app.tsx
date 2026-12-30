import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Repo, StudyService, type SqlDriver } from '@sq/core';
import { isTauri } from '../platform/env';
import { t } from './i18n';

export interface AppServices {
  repo: Repo;
  study: StudyService;
  driver: SqlDriver;
  /** Forces pending writes to disk (browser build). */
  flush: () => Promise<void>;
}

const Ctx = createContext<AppServices | null>(null);

export function useApp(): AppServices {
  const v = useContext(Ctx);
  if (!v) throw new Error('AppProvider missing');
  return v;
}

async function openDriver(): Promise<{ driver: SqlDriver; flush: () => Promise<void>; notice?: string }> {
  if (isTauri) {
    const { TauriDriver } = await import('../platform/db-tauri');
    const { invoke } = await import('@tauri-apps/api/core');
    const info = await invoke<{ notice: string | null }>('db_info').catch(() => ({ notice: null }));
    return { driver: new TauriDriver(), flush: async () => {}, notice: info.notice ?? undefined };
  }
  const { openBrowserDb } = await import('../platform/db-browser');
  const driver = await openBrowserDb();
  return { driver, flush: (driver as unknown as { flush: () => Promise<void> }).flush };
}

/**
 * Opens storage and runs migrations once per page, however many times the provider mounts
 * (React's development mode runs effects twice; two concurrent migrations on the shared
 * native database would collide).
 */
let opening: Promise<{ services: AppServices; notice?: string }> | null = null;
function openServices() {
  opening ??= (async () => {
    const { driver, flush, notice } = await openDriver();
    const repo = await Repo.open(driver);
    const services = { repo, study: new StudyService(repo), driver, flush };
    // Dev server only (stripped from builds): lets screenshot scripts seed sample content.
    if (import.meta.env.DEV) (window as unknown as { __sq?: AppServices }).__sq = services;
    return { services, notice };
  })();
  opening.catch(() => { opening = null; });
  return opening;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ services?: AppServices; error?: string; notice?: string }>({});
  useEffect(() => {
    (async () => {
      try {
        setState(await openServices());
      } catch (e) {
        console.error(e);
        setState({ error: String((e as Error)?.message ?? e) });
      }
    })();
  }, []);
  if (state.error)
    return (
      <div className="grid h-full place-items-center p-10 text-center">
        <div className="max-w-md">
          <h1 className="text-xl font-semibold">{t('Não foi possível abrir seus dados')}</h1>
          <p className="mt-2 text-ink-300">{state.error}</p>
          <p className="mt-4 text-sm text-ink-400">{t('Seus dados não foram apagados. Feche e abra o aplicativo novamente; se o problema continuar, restaure um backup em Configurações.')}</p>
        </div>
      </div>
    );
  if (!state.services)
    return (
      <div className="grid h-full place-items-center text-ink-400">
        <div className="flex items-center gap-3"><span className="size-3 animate-ping rounded-full bg-brand-400" /> {t('Carregando…')}</div>
      </div>
    );
  return (
    <Ctx.Provider value={state.services}>
      {state.notice && (
        <div role="alert" className="fixed inset-x-0 top-0 z-[70] flex items-start gap-3 border-b border-xp-500/40 bg-ink-900 px-6 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-sm text-xp-400">
          <span className="flex-1">{state.notice}</span>
          <button className="text-ink-300 hover:text-ink-100" onClick={() => setState((s) => ({ ...s, notice: undefined }))}>{t('Entendi')}</button>
        </div>
      )}
      {children}
    </Ctx.Provider>
  );
}
