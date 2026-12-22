import { useEffect } from 'react';
import { isTauri } from '../platform/env';

/**
 * Bloqueia print e gravação de tela (FLAG_SECURE) no app Android enquanto o aluno faz uma atividade
 * do professor (simulado da turma, lição de trilha da turma). No computador, no navegador e no iPhone
 * não há como bloquear: lá só vale o bloqueio de copiar o texto (ui/NoCopy.tsx).
 */
const isAndroidApp = isTauri && typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

async function setSecure(on: boolean) {
  if (!isAndroidApp) return;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('set_secure_screen', { on });
  } catch {
    // Versão antiga do app (sem o comando): segue sem o bloqueio.
  }
}

export function useSecureScreen(active: boolean) {
  useEffect(() => {
    if (!active || !isAndroidApp) return;
    void setSecure(true);
    return () => void setSecure(false);
  }, [active]);
}
