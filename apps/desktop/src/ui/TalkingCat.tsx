import { useEffect, useRef, useState } from 'react';
import type { CatBreed } from '../lib/catBreeds';
import { randomCatPhrase } from '../lib/catPhrases';
import { t } from '../lib/i18n';
import { CAT_TRICK_MS, Cat, randomIdleTrick, type CatTrick } from './Cat';
import { cx } from './kit';
import { reducedMotion, toDrawing, useCatPokes } from './useCatPokes';

const BUBBLE_MS = 3600;

/**
 * O Otto de corpo inteiro. Clicar nele é cutucar: ora um gesto, ora uma reclamação, até ele se esconder (lib/catPokes.ts).
 * Com `idle`, ele respira quietinho e, de vez em quando, faz uma gracinha sozinho (às vezes um cochilo)
 * e de vez em quando fala também. Nada disso roda com a aba escondida ou com "reduzir movimento".
 */
export function TalkingCat({ streak, size, breed, idle = false, bubbleSide = 'top', className }: {
  streak: number; size: number; breed?: CatBreed; idle?: boolean; bubbleSide?: 'top' | 'right'; className?: string;
}) {
  const [trick, setTrick] = useState<{ name: CatTrick; n: number } | null>(null);
  const [bubble, setBubble] = useState<{ text: string; n: number } | null>(null);
  const trickTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const bubbleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastPhrase = useRef<string | undefined>(undefined);
  const busy = useRef(false);
  const box = useRef<HTMLSpanElement>(null);
  const poke = useCatPokes();
  const poked = useRef(false);
  poked.current = poke.awake;

  useEffect(() => () => { clearTimeout(trickTimer.current); clearTimeout(bubbleTimer.current); }, []);

  const play = (name: CatTrick) => {
    if (reducedMotion()) return;
    clearTimeout(trickTimer.current);
    busy.current = true;
    setTrick({ name, n: Date.now() });
    trickTimer.current = setTimeout(() => { busy.current = false; setTrick(null); }, CAT_TRICK_MS[name]);
  };
  const say = () => {
    const text = randomCatPhrase(lastPhrase.current);
    lastPhrase.current = text;
    clearTimeout(bubbleTimer.current);
    setBubble({ text, n: Date.now() });
    bubbleTimer.current = setTimeout(() => setBubble(null), BUBBLE_MS);
  };

  // Sozinho: uma gracinha a cada 12 a 25 segundos; em mais ou menos 1 de cada 4, ele fala também.
  useEffect(() => {
    if (!idle) return;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      timer = setTimeout(() => {
        if (document.visibilityState === 'visible' && !busy.current && !poked.current) {
          play(randomIdleTrick());
          if (Math.random() < 0.25) say();
        }
        next();
      }, 12_000 + Math.random() * 13_000);
    };
    next();
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idle]);

  const move = poke.move;
  const said = poke.line ?? (poke.awake ? null : bubble);
  const tapTo = move?.name === 'tapa' ? toDrawing(box.current?.querySelector('svg') ?? null, move.at) ?? { x: 74, y: 44 } : undefined;
  return (
    <span className={cx('relative inline-block', className)}>
      <button type="button" onClick={poke.onClick} aria-label={t('Tocar no gatinho')} title={t('Tocar no gatinho')}
        className="-m-1 rounded-xl p-1 transition-colors hover:bg-ink-800 focus-visible:outline-2 focus-visible:outline-brand-500">
        <span ref={box} className={cx(idle && !move && 'sq-cat-breathe')}>
          <Cat key={move ? `c${move.n}` : trick?.n ?? 0} streak={streak} size={size} trick={move ? null : trick?.name} poke={move?.name} tapTo={tapTo} breed={breed} />
        </span>
      </button>
      {said && (
        <span key={said.n} role="status" aria-live="polite"
          className={cx('sq-cat-bubble pointer-events-none absolute z-20 w-max max-w-[190px] rounded-2xl border border-ink-600 bg-ink-900 px-3 py-2 text-[13px] font-medium leading-snug text-ink-100 shadow-lg',
            bubbleSide === 'top' ? 'bottom-[calc(100%+6px)] left-0' : 'left-[calc(100%+8px)] top-0')}>
          {said.text}
          <span aria-hidden className={cx('absolute size-2.5 rotate-45 border-ink-600 bg-ink-900',
            bubbleSide === 'top' ? '-bottom-[6px] left-5 border-b border-r' : '-left-[6px] top-4 border-b border-l')} />
        </span>
      )}
    </span>
  );
}
