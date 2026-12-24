import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { SleepyCat } from './SleepyCat';
import { Logo } from './kit';
import { breedFor, storedBreed } from '../lib/catBreeds';
import { currentPlan } from '../lib/premium';
import { restAllowed, restDelay, useIdle } from '../lib/rest';
import { t } from '../lib/i18n';

/**
 * Tela de descanso: depois de 1 minuto sem mexer, a logo do Study Quest aparece grande com o gatinho
 * dormindo em cima (respirando e soltando "Zzz"; de gorrinho no Natal). Tocar, clicar, mexer o mouse ou
 * apertar uma tecla volta para a mesma tela, do jeito que estava. Não abre em lição, exercício, revisão,
 * simulado, ENEM e redação (ver lib/rest.ts).
 */
export function RestWatcher({ enabled }: { enabled: boolean }) {
  const { pathname } = useLocation();
  const [delay] = useState(() => restDelay());
  const [idle, wake] = useIdle(delay, enabled && restAllowed(pathname));
  return idle ? <RestScreen onWake={wake} /> : null;
}

const LOGO = 'min(46vw, 34vh, 230px)';

export function RestScreen({ onWake }: { onWake: () => void }) {
  const [breed] = useState(() => breedFor(storedBreed(), currentPlan() !== null));
  const from = useRef<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    box.current?.focus();
    // Tecla: volta sem que a tecla faça nada na tela de baixo (ex.: Enter num botão com foco).
    const onKey = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); onWake(); };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onWake]);

  return (
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t('Tela de descanso')} data-testid="tela-descanso"
      className="sq-rest fixed inset-0 z-[90] grid cursor-pointer select-none place-items-center overflow-hidden bg-ink-950 outline-none"
      onClick={onWake}
      // Toque: volta e não deixa o toque "atravessar" e apertar algo na tela de baixo.
      onTouchEnd={(e) => { e.preventDefault(); onWake(); }}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse') return;
        const f = from.current;
        if (!f) { from.current = { x: e.clientX, y: e.clientY }; return; }
        if (Math.hypot(e.clientX - f.x, e.clientY - f.y) > 24) onWake();
      }}>
      <div className="sq-rest-float flex flex-col items-center px-6 text-center">
        <div className="flex flex-col items-center" style={{ width: LOGO }}>
          <SleepyCat breed={breed} awake={false} cushion={false} size={1} title={t('Gatinho dormindo em cima da logo do Study Quest')}
            className="sq-rest-cat relative z-10 h-auto w-[128%] max-w-none" />
          <div className="sq-rest-logo w-full" style={{ marginTop: `calc(${LOGO} * -0.2)` }}>
            <Logo size={1} />
          </div>
        </div>
        <div className="mt-7 text-[clamp(28px,7vw,40px)] font-bold tracking-[-0.03em] text-ink-100">Study Quest</div>
        <div className="mt-2 text-[14px] text-ink-400">{t('Toque na tela ou aperte uma tecla para voltar')}</div>
      </div>
    </div>
  );
}
