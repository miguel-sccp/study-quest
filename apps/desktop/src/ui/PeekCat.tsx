import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTheme } from '../lib/theme';
import { breedCatColors, catColors, catLevel } from '../lib/cat';
import type { CatBreed } from '../lib/catBreeds';
import { randomCatPhrase } from '../lib/catPhrases';
import { isChristmasSeason } from '../lib/season';
import { t } from '../lib/i18n';
import { cx } from './kit';
import { SwatPaw } from './SwatPaw';
import { reducedMotion, toDrawing, useCatPokes, type CatPoke } from './useCatPokes';

export type CatMood = 'normal' | 'feliz' | 'calmo';

/** As pupilas acompanham o mouse (ou o dedo). Parado com "reduzir movimento". */
function useEyes<T extends HTMLElement>(ref: React.RefObject<T | null>, on: boolean) {
  useEffect(() => {
    if (!on || reducedMotion()) return;
    const h = (e: PointerEvent) => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height * 0.6);
      const d = Math.hypot(dx, dy) || 1;
      const f = Math.min(1, d / 160);
      el.style.setProperty('--sq-olho-x', `${((dx / d) * 9 * f).toFixed(1)}px`);
      el.style.setProperty('--sq-olho-y', `${((dy / d) * 7 * f).toFixed(1)}px`);
    };
    addEventListener('pointermove', h, { passive: true });
    return () => removeEventListener('pointermove', h);
  }, [ref, on]);
}

/**
 * O gatinho espiando por cima de uma folha: só a cabeça, o rabo e as patas (as patas ficam na frente da folha).
 * As cores são as mesmas do gatinho de corpo inteiro (ui/Cat.tsx): ofensiva, raça, gato de fogo e Natal.
 */
function PeekHead({ streak, breed, festive, svgRef, tapTo }: {
  streak: number; breed?: CatBreed; festive: boolean; svgRef?: React.Ref<SVGSVGElement>; tapTo?: { x: number; y: number };
}) {
  const { resolved: theme } = useTheme();
  const level = catLevel(streak);
  const b = breed ? breedCatColors(breed, theme) : null;
  const c = b ?? catColors(level, theme);
  const eye = b ? b.eye : level > 0 ? '#2b9348' : theme === 'dark' ? '#f5d547' : '#2b9348';
  const tip = b?.points ?? c.fur;
  const tail = 'M296 262 C318 232 332 196 326 160 C321 132 304 116 318 96 C326 86 338 90 340 100';
  // Sobra em cima para o gorrinho e as chamas.
  const top = festive || level >= 1 ? -40 : 0;
  return (
    <svg ref={svgRef} viewBox={`0 ${top} 360 ${236 - top}`} aria-hidden="true" className="sq-peek" style={b && level <= 0 ? { filter: 'saturate(0.45)' } : undefined}>
      <defs>
        <clipPath id="sq-olho-e"><ellipse cx="113" cy="128" rx="22" ry="26" /></clipPath>
        <clipPath id="sq-olho-d"><ellipse cx="207" cy="128" rx="22" ry="26" /></clipPath>
        <clipPath id="sq-cabeca"><path d={HEAD} /></clipPath>
      </defs>
      <g className="sq-peek-rabo" fill="none" strokeLinecap="round">
        <path d={tail} stroke={c.line} strokeWidth="32" />
        <path d={tail} stroke={tip} strokeWidth="20" />
      </g>
      <g className="sq-peek-cabeca">
        {level >= 1 && (
          <g className="sq-cat-fire"><g className="sq-cat-flames" transform="translate(-68 -46) scale(3.8)">
            <path d="M33 30 C28 18 36 10 34 0 C44 10 46 20 40 30 Z" fill="#ffb703" />
            <path d="M87 30 C92 18 84 10 86 0 C76 10 74 20 80 30 Z" fill="#ffb703" />
          </g></g>
        )}
        {b?.fluffy && <path d="M46 140 L14 152 L42 164 L18 186 L56 188 M274 140 L306 152 L278 164 L302 186 L264 188" fill={c.fur} stroke={c.line} strokeWidth="6" strokeLinejoin="round" />}
        <path d={HEAD} fill={c.fur} />
        <g clipPath="url(#sq-cabeca)">
          {b?.points && <><path d="M20 0 L120 0 L96 52 L40 92 Z" fill={b.points} /><path d="M300 0 L200 0 L224 52 L280 92 Z" fill={b.points} /></>}
          {b?.patches && <><ellipse cx="92" cy="84" rx="52" ry="38" fill={b.patches[1]} /><ellipse cx="236" cy="78" rx="42" ry="30" fill={b.patches[0]} /></>}
        </g>
        <path d={HEAD} fill="none" stroke={c.line} strokeWidth="6" strokeLinejoin="round" />
        <path d="M62 64 L59 33 L87 51 C77 54 69 58 62 64 Z M258 64 L261 33 L233 51 C243 54 251 58 258 64 Z" fill={c.inner} />
        {b?.stripe && <path d="M130 50 L136 72 M160 46 L160 72 M190 50 L184 72" stroke={b.stripe} strokeWidth="9" strokeLinecap="round" />}
        <path d="M160 156 C188 150 212 166 208 190 C204 212 182 222 160 222 C138 222 116 212 112 190 C108 166 132 150 160 156 Z" fill={b?.points ?? c.belly} />
        <g className="sq-peek-olhos">
          <Eye x={113} side="e" eye={eye} fur={c.fur} line={c.line} />
          <Eye x={207} side="d" eye={eye} fur={c.fur} line={c.line} />
        </g>
        <path d="M172 190 L178 202 L183 187 Z" fill="#fff" stroke={c.line} strokeWidth="3" strokeLinejoin="round" />
        <path d="M150 166 H170 Q172 170 160 179 Q148 170 150 166 Z" fill="#f28482" stroke={c.line} strokeWidth="3" strokeLinejoin="round" />
        <path d="M160 179 V184 M160 184 Q150 196 136 189 M160 184 Q172 198 192 182" fill="none" stroke={c.line} strokeWidth="5" strokeLinecap="round" />
        <ellipse className="sq-peek-bocao" cx="160" cy="203" rx="19" ry="17" fill="#7a1f2b" stroke={c.line} strokeWidth="5" />
        <path d="M88 170 L22 160 M88 184 L26 192 M232 170 L298 160 M232 184 L294 192" stroke={c.line} strokeWidth="3.5" strokeLinecap="round" />
        {festive && (
          <g transform="translate(-68 -46) scale(3.8)" strokeLinejoin="round" stroke={c.line} strokeWidth="1.6">
            <path d="M41 26 C43 13 58 6 74 7 C85 9 93 15 97 25 C91 20 84 18 79 20 C80 22 80 24 80 26 Z" fill="#e63946" />
            <rect x="38" y="22" width="45" height="8" rx="4" fill="#f8f9fa" />
            <circle cx="97" cy="26" r="5" fill="#f8f9fa" />
          </g>
        )}
      </g>
      {tapTo && <SwatPaw to={tapTo} bases={PAW_BASES} k={1} max={235} fur={c.fur} paw={b?.points ?? b?.white ?? c.fur} line={c.line} />}
    </svg>
  );
}

/** De onde sai o braço do tapinha: atrás das duas patas apoiadas na folha. */
const PAW_BASES = [{ x: 85, y: 246 }, { x: 235, y: 246 }];
const HEAD = 'M42 146 C38 118 42 96 51 78 L45 22 Q45 7 58 15 L106 46 C123 41 141 39 160 39 C179 39 197 41 214 46 L262 15 Q275 7 275 22 L269 78 C278 96 282 118 278 146 C276 202 218 232 160 232 C102 232 44 202 42 146 Z';

function Eye({ x, side, eye, fur, line }: { x: number; side: 'e' | 'd'; eye: string; fur: string; line: string }) {
  // A pálpebra desce para o lado do nariz: é o que dá a cara de quem está tramando.
  const lid = side === 'e' ? 'M84 88 H142 V119 L84 106 Z' : 'M236 88 H178 V119 L236 106 Z';
  return (
    <g className={`sq-peek-olho-${side}`}>
      <g clipPath={`url(#sq-olho-${side})`}>
        <rect x={x - 25} y="100" width="50" height="56" fill={eye} />
        <g className="sq-peek-pupila"><ellipse cx={x} cy="130" rx="8" ry="19" fill="#141414" /><circle cx={x + 5} cy="125" r="5" fill="#fff" /></g>
        <path className="sq-peek-palpebra" d={lid} fill={fur} stroke={line} strokeWidth="5" />
      </g>
      <ellipse cx={x} cy="128" rx="22" ry="26" fill="none" stroke={line} strokeWidth="5" />
    </g>
  );
}

function Paws({ streak, breed, up }: { streak: number; breed?: CatBreed; up?: number }) {
  const { resolved: theme } = useTheme();
  const b = breed ? breedCatColors(breed, theme) : null;
  const c = b ?? catColors(catLevel(streak), theme);
  return (
    <svg viewBox="0 0 360 52" aria-hidden="true">
      <g fill={b?.points ?? b?.white ?? c.fur} stroke={c.line} strokeWidth="6" strokeLinecap="round">
        {[50, 200].map((x, i) => up !== i && (
          <g key={x}><rect x={x} y="4" width="70" height="44" rx="22" /><path d={`M${x + 25} 30 V44 M${x + 45} 30 V44`} strokeWidth="4.5" /></g>
        ))}
      </g>
    </svg>
  );
}

/**
 * Cena do Otto: ele aparece por trás da folha, com o balão de fala do lado. Clicar nele é cutucar (ver lib/catPokes.ts):
 * às vezes ele só faz um gesto, às vezes reclama, e no fim se esconde atrás da folha.
 * `phrase` fixa a fala de quando ninguém cutuca (acerto, erro, fim da lição); sem ela, é uma das falas aprovadas, sorteada.
 */
export function PeekScene({ streak, breed, mood = 'normal', phrase, talk = true, className, children }: {
  streak: number; breed?: CatBreed; mood?: CatMood; phrase?: string; talk?: boolean; className?: string; children: ReactNode;
}) {
  const btn = useRef<HTMLButtonElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  useEyes(btn, true);
  const festive = isChristmasSeason();
  const { move, line, awake, onClick } = useCatPokes();
  const [general, setGeneral] = useState(() => randomCatPhrase());
  // Enquanto ele reage, o balão geral some; quando se acalma, volta com outra fala geral.
  useEffect(() => { if (awake) setGeneral((last) => randomCatPhrase(last)); }, [awake]);
  const text = line?.text ?? (awake ? null : phrase ?? general);
  const tapTo = tapPoint(move, svg.current);
  const up = tapTo && (Math.abs(tapTo.x - PAW_BASES[0]!.x) <= Math.abs(tapTo.x - PAW_BASES[1]!.x) ? 0 : 1);
  return (
    <div className={cx('sq-cena', className)} data-cutucada={move?.name}>
      <div className="sq-cena-topo">
        {talk && text ? <div key={text} role="status" className="sq-balao">{text}</div> : <span />}
        <button ref={btn} type="button" aria-label={t('Tocar no gatinho')} title={t('Tocar no gatinho')} onClick={onClick}
          className={cx('sq-peek-btn', `sq-humor-${move ? 'normal' : mood}`)}>
          <PeekHead streak={streak} breed={breed} festive={festive} svgRef={svg} tapTo={tapTo} />
        </button>
      </div>
      <div className="sq-patas"><Paws streak={streak} breed={breed} up={up} /></div>
      <div className="sq-folha">{children}</div>
    </div>
  );
}

const tapPoint = (move: CatPoke | null, svg: SVGSVGElement | null) => (move?.name === 'tapa' ? toDrawing(svg, move.at) ?? { x: 200, y: 110 } : undefined);

/** Só o gatinho, espiando por cima da barra da correção (sem balão próprio e sem toque). */
export function PeekCorner({ streak, breed, mood, phrase, onTap }: { streak: number; breed?: CatBreed; mood: CatMood; phrase?: string; onTap?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div ref={ref} aria-hidden={!phrase} className="sq-canto">
      {phrase && (onTap
        ? <button type="button" className="sq-balao pointer-events-auto underline decoration-2 underline-offset-4" onClick={onTap}>{phrase}</button>
        : <div className="sq-balao" role="status">{phrase}</div>)}
      <div className={cx('sq-peek-btn', `sq-humor-${mood}`)}><PeekHead streak={streak} breed={breed} festive={false} /></div>
    </div>
  );
}
