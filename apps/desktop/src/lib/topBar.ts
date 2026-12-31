import { useEffect } from 'react';
import { isTauri } from '../platform/env';

/**
 * Cor da barra do navegador (em cima, no celular e no app da tela de início) igual ao topo do app.
 * - Safari até o iOS 18 e Chrome do Android leem <meta name="theme-color">.
 * - O Safari 26 em diante ignora a meta e tira a cor de um elemento fixo no topo, mas só relê quando
 *   um elemento fixo entra ou sai da página. Por isso a faixa de dois quadros em `nudgeSafari`.
 * Nos apps instalados (Tauri) não há barra de navegador: a faixa não entra.
 */
const narrow = typeof matchMedia === 'function' ? matchMedia('(max-width: 767px)') : null;
let appBars = 0; // telas com a barra de cima do próprio app (bg-ink-950) abertas agora

export function paintTopBar() {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const tone = appBars > 0 && narrow?.matches ? '--color-ink-950' : '--color-ink-900';
  const color = getComputedStyle(document.documentElement).getPropertyValue(tone).trim();
  if (!meta || !color || meta.content === color) return;
  meta.content = color;
  if (!isTauri) nudgeSafari(color);
}

function nudgeSafari(color: string) {
  const strip = document.createElement('div');
  strip.dataset.sqBarra = '';
  strip.setAttribute('aria-hidden', 'true');
  strip.style.cssText = `position:fixed;top:0;left:0;right:0;height:16px;z-index:2147483647;pointer-events:none;background:${color}`;
  document.body.append(strip);
  requestAnimationFrame(() => requestAnimationFrame(() => strip.remove()));
}

narrow?.addEventListener('change', paintTopBar);

/** Para a barra de cima do celular: enquanto ela está na tela, a barra do navegador usa a cor dela. */
export function useAppTopBar() {
  useEffect(() => {
    appBars++;
    paintTopBar();
    return () => {
      appBars--;
      paintTopBar();
    };
  }, []);
}
