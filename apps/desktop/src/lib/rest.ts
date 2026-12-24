import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Tela de descanso: depois de um tempo sem mexer (mouse, teclado, toque, rolagem), aparece a logo com o
 * gatinho dormindo em cima. Qualquer toque ou tecla volta para a tela de onde o aluno estava.
 */
export const REST_AFTER_MS = 60_000; // 1 minuto (pedido do Miguel)

/**
 * Telas em que a tela de descanso nunca abre, para não atrapalhar quem está lendo ou fazendo prova:
 * lição (com videoaula e "Ouvir a lição"), exercícios, revisão, simulados (com cronômetro), Simulado ENEM e Redação.
 */
const QUIET_ROUTES = [/^\/licao\//, /^\/praticar\//, /^\/simulado\//, /^\/revisar\/?$/, /^\/enem(\/|$)/, /^\/redacao(\/|$)/];

export function restAllowed(pathname: string): boolean {
  return !QUIET_ROUTES.some((r) => r.test(pathname));
}

/**
 * Quanto esperar parado. Nos testes automáticos fica desligada (um teste lento não pode cair nela),
 * a não ser que o teste peça um tempo pelo localStorage 'sq-descanso-ms'.
 */
export function restDelay(e2e = !!import.meta.env.VITE_E2E): number | null {
  let custom: string | null = null;
  try { custom = localStorage.getItem('sq-descanso-ms'); } catch { /* sem armazenamento */ }
  const n = custom ? Number(custom) : NaN;
  if (Number.isFinite(n) && n > 0) return n;
  return e2e ? null : REST_AFTER_MS;
}

/** Quanto falta para ficar parado `ms` desde a última mexida (0 = já está parado). */
export function restRemaining(lastActivity: number, now: number, ms: number): number {
  return Math.max(0, lastActivity + ms - now);
}

const ACTIVITY = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;

/**
 * Fica `true` depois de `ms` sem nenhuma mexida, enquanto `enabled`. `wake()` volta a contar do zero.
 * As mexidas só anotam a hora (sem refazer o cronômetro a cada movimento do mouse).
 */
export function useIdle(ms: number | null, enabled: boolean): [boolean, () => void] {
  const [idle, setIdle] = useState(false);
  const last = useRef(Date.now());
  const [round, setRound] = useState(0);
  const wake = useCallback(() => { last.current = Date.now(); setIdle(false); setRound((r) => r + 1); }, []);

  useEffect(() => {
    if (!enabled || ms == null) { setIdle(false); return; }
    last.current = Date.now();
    const mark = () => { last.current = Date.now(); };
    ACTIVITY.forEach((ev) => window.addEventListener(ev, mark, { capture: true, passive: true }));
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      const left = restRemaining(last.current, Date.now(), ms);
      if (left === 0) {
        setIdle(true);
        ACTIVITY.forEach((ev) => window.removeEventListener(ev, mark, { capture: true }));
      } else timer = setTimeout(check, left + 50);
    };
    timer = setTimeout(check, ms);
    return () => {
      clearTimeout(timer);
      ACTIVITY.forEach((ev) => window.removeEventListener(ev, mark, { capture: true }));
    };
  }, [ms, enabled, round]);

  return [idle && enabled, wake];
}
