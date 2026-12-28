import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { createPokes, POKE_MS, type PokeMove, type PokeReaction } from '../lib/catPokes';
import { playMeow } from '../lib/sound';

const LINE_MS = 3600;
export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
// Um só para o app: as falas seguem em rodízio mesmo trocando de tela.
const pokes = createPokes();

export interface CatPoke { name: PokeMove; n: number; at: { x: number; y: number } | null }

/** Liga os cliques no gatinho à história de lib/catPokes.ts. `awake` fica ligado do clique até ele se acalmar. */
export function useCatPokes() {
  const [move, setMove] = useState<CatPoke | null>(null);
  const [line, setLine] = useState<{ text: string; n: number } | null>(null);
  const [awake, setAwake] = useState(false);
  const timers = useRef<{ move?: ReturnType<typeof setTimeout>; line?: ReturnType<typeof setTimeout> }>({});
  const hidden = useRef(false);
  const n = useRef(0);
  useEffect(() => { const all = timers.current; return () => { clearTimeout(all.move); clearTimeout(all.line); }; }, []);

  const run = useCallback((r: PokeReaction, at: CatPoke['at'] = null) => {
    clearTimeout(timers.current.move);
    clearTimeout(timers.current.line);
    n.current++;
    setAwake(true);
    setMove({ name: r.move, n: n.current, at });
    setLine(r.line ? { text: r.line, n: n.current } : null);
    hidden.current = r.move === 'esconde' || r.move === 'vigia';
    if (r.move === 'susto') playMeow();
    timers.current.move = setTimeout(() => {
      if (r.move === 'esconde') run({ move: 'vigia' });
      else if (r.move === 'vigia') run(pokes.comeBack(reducedMotion()));
      else setMove(null);
    }, POKE_MS[r.move]);
    if (!hidden.current) timers.current.line = setTimeout(() => { setLine(null); setAwake(false); }, LINE_MS);
  }, []);

  const onClick = useCallback((e: MouseEvent) => {
    if (hidden.current) return; // escondido, ele não responde
    const r = pokes.poke(Date.now(), reducedMotion());
    // Pelo teclado o clique não tem lugar: o tapinha vai para um ponto padrão.
    if (r) run(r, e.detail === 0 ? null : { x: e.clientX, y: e.clientY });
  }, [run]);

  return { move, line, awake, onClick };
}

/** Ponto da tela convertido para as medidas do desenho (viewBox) do SVG. */
export function toDrawing(svg: SVGSVGElement | null, p: { x: number; y: number } | null) {
  const m = svg?.getScreenCTM();
  if (!m || !p) return null;
  const q = new DOMPoint(p.x, p.y).matrixTransform(m.inverse());
  return { x: q.x, y: q.y };
}
