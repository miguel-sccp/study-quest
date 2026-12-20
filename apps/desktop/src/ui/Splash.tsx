import { useEffect, useState } from 'react';
import { Cat } from './Cat';
import { playOpening } from '../lib/sound';
import { resolvedTheme } from '../lib/theme';
import { cx } from './kit';

/**
 * Abertura do app: "Study Quest" entra na tela com o gatinho ao lado (preto no tema escuro, branco no claro),
 * o som cresce baixinho até um "pim", o gatinho fica laranja e a tela inicial aparece.
 * Toque para pular. Não aparece nos testes automáticos.
 */
const PIM_MS = 1100;
const END_MS = 2000;

export const splashEnabled = !import.meta.env.VITE_E2E;

export function Splash({ onDone }: { onDone: () => void }) {
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [lit, setLit] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const theme = resolvedTheme();

  useEffect(() => {
    playOpening(PIM_MS / 1000);
    const t1 = setTimeout(() => setLit(true), reduce ? 300 : PIM_MS);
    const t2 = setTimeout(() => setLeaving(true), reduce ? 700 : END_MS);
    const t3 = setTimeout(onDone, reduce ? 900 : END_MS + 350);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [onDone, reduce]);

  return (
    <div role="presentation" onClick={onDone}
      className={cx('fixed inset-0 z-[100] grid place-items-center bg-ink-950 transition-opacity duration-300', leaving && 'pointer-events-none opacity-0')}>
      <div className="flex items-center gap-4">
        <div className={cx('sq-splash-cat', lit && 'sq-splash-cat-lit')}>
          <Cat level={lit ? 0.75 : 0} theme={theme} size={96} title="Gatinho do Study Quest" />
        </div>
        <div className="sq-splash-title text-[44px] font-bold tracking-[-0.03em] text-ink-100">Study Quest</div>
      </div>
    </div>
  );
}
