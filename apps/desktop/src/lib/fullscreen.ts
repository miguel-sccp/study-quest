import { useSyncExternalStore } from 'react';
import { isMobile, isTauri } from '../platform/env';

/**
 * Tela cheia no app de computador (Windows e Linux).
 * - F11 liga/desliga; Esc sai (se nenhuma janela de diálogo estiver aberta, porque aí o Esc fecha o diálogo);
 * - também dá para ligar em Configurações → Aparência e sons → Tela cheia;
 * - a escolha fica guardada e o app abre do mesmo jeito da próxima vez.
 * No Mac fica para depois (lá já existe o botão verde da janela). No navegador e no celular não aparece.
 */

const KEY = 'sq-tela-cheia';
const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform || navigator.userAgent);

/** Só no app instalado de Windows e Linux. */
export const fullscreenSupported = isTauri && !isMobile && !isMac;

type Keyish = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>;

/** O que uma tecla faz com a tela cheia: liga/desliga (F11), sai (Esc) ou nada. */
export function fullscreenKeyAction(e: Keyish, isFull: boolean, dialogOpen: boolean): 'toggle' | 'exit' | null {
  if (e.key === 'F11' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) return 'toggle';
  if (e.key === 'Escape' && isFull && !dialogOpen && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) return 'exit';
  return null;
}

export function fullscreenSaved(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
}

function save(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* sem armazenamento */
  }
}

let current = false;
const listeners = new Set<() => void>();
function setCurrent(on: boolean) {
  if (current === on) return;
  current = on;
  listeners.forEach((l) => l());
}

async function appWindow() {
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  return getCurrentWindow();
}

/** Liga ou desliga a tela cheia e guarda a escolha. */
export async function setFullscreen(on: boolean) {
  if (!fullscreenSupported) return;
  save(on);
  setCurrent(on);
  try {
    await (await appWindow()).setFullscreen(on);
  } catch {
    // Versão sem permissão para tela cheia: volta a mostrar como estava.
    setCurrent(false);
  }
}

export function toggleFullscreen() {
  return setFullscreen(!current);
}

/** Confere com a janela de verdade (ex.: o sistema tirou da tela cheia por fora). */
async function syncFromWindow() {
  try {
    const full = await (await appWindow()).isFullscreen();
    if (full !== current) save(full);
    setCurrent(full);
  } catch {
    /* segue com o que já sabe */
  }
}

let installed = false;

/** Chamar uma vez ao abrir o app: volta a tela cheia guardada e liga os atalhos F11 e Esc. */
export function installFullscreen() {
  if (!fullscreenSupported || installed) return;
  installed = true;
  if (fullscreenSaved()) void setFullscreen(true);
  window.addEventListener('keydown', (e: KeyboardEvent) => {
    // Com a tela de descanso aberta a tecla não chega aqui: ela só acorda o app.
    const dialogOpen = !!document.querySelector('[role="dialog"][aria-modal="true"]');
    const action = fullscreenKeyAction(e, current, dialogOpen);
    if (!action) return;
    e.preventDefault();
    void (action === 'toggle' ? toggleFullscreen() : setFullscreen(false));
  });
  // Espera a janela parar de mudar de tamanho antes de conferir, para não pegar o meio da troca.
  let timer: ReturnType<typeof setTimeout> | undefined;
  window.addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(() => void syncFromWindow(), 400);
  });
}

export function useFullscreen(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => current);
  return [on, (v: boolean) => void setFullscreen(v)];
}
