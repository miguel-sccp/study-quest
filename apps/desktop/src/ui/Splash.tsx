import { useEffect, useState } from 'react';
import { SleepyCat } from './SleepyCat';
import { breedFor, sleepyDefaultFur, storedBreed } from '../lib/catBreeds';
import { currentPlan } from '../lib/premium';
import { playOpening } from '../lib/sound';
import { resolvedTheme } from '../lib/theme';
import { cx } from './kit';
import { t } from '../lib/i18n';

/**
 * Abertura do app: "Study Quest" entra na tela com o gatinho dormindo enrolado ao lado. O som cresce baixinho
 * até um "pim" e o gatinho acorda: o padrão (preto no tema escuro, branco no claro) fica laranja; no Premium,
 * a raça escolhida acorda com as cores dela. Depois a tela inicial aparece.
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
  const [breed] = useState(() => breedFor(storedBreed(), currentPlan() !== null));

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
      <div className="flex flex-col items-center gap-2 sm:flex-row sm:gap-4">
        <div className={cx('sq-splash-cat', lit && 'sq-splash-cat-lit')}>
          <SleepyCat breed={breed} awake={lit} startFur={breed.id === 'padrao' ? sleepyDefaultFur(theme) : undefined} size={180} title={t('Gatinho do Study Quest')} />
        </div>
        <div className="sq-splash-title text-[44px] font-bold tracking-[-0.03em] text-ink-100">Study Quest</div>
      </div>
    </div>
  );
}
