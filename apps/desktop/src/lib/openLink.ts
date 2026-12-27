import { isTauri } from '../platform/env';

/** Abre um endereço fora do app: no navegador do aparelho (app instalado) ou numa aba nova. */
export async function openLink(url: string): Promise<void> {
  if (isTauri) {
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(url);
  } else window.open(url, '_blank', 'noopener');
}
