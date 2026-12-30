import { useTheme } from '../lib/theme';
import { cx } from './kit';
import { breedCatColors, catColors, catLevel, mix, type CatTrick } from '../lib/cat';
import type { CatBreed } from '../lib/catBreeds';
import { t } from '../lib/i18n';
import { isChristmasSeason } from '../lib/season';
import type { PokeMove } from '../lib/catPokes';
import { SwatPaw } from './SwatPaw';

export { catColors, catLevel, FIRE_CAT_DAYS, CAT_TRICKS, CAT_TRICK_MS, randomIdleTrick, type CatTrick } from '../lib/cat';

/**
 * Gatinho do Study Quest (versão provisória, até chegar o desenho do Miguel).
 * Ofensiva apagada: preto no tema escuro, branco no tema claro.
 * Ofensiva acesa: laranja, mais forte quanto maior a ofensiva; com 30 dias ou mais vira o gato de fogo.
 * Com uma raça escolhida (breed, diferente da padrão), fica com as cores e marcas da raça;
 * com a ofensiva apagada ele fica desbotado, e com 30 dias ganha as chamas do gato de fogo.
 * No tema de Natal (lib/season.ts) ganha gorrinho e cachecol por cima do desenho.
 */

export function Cat({ streak = 0, level: forced, size = 72, theme: forcedTheme, className, title, festive = isChristmasSeason(), trick, poke, tapTo, breed }: {
  streak?: number; level?: number; size?: number; theme?: 'light' | 'dark'; className?: string; title?: string; festive?: boolean; trick?: CatTrick | null;
  poke?: PokeMove; tapTo?: { x: number; y: number };
  breed?: CatBreed;
}) {
  const { resolved } = useTheme();
  const theme = forcedTheme ?? resolved;
  const level = forced ?? catLevel(streak);
  const { b, c, eye, paw } = catLook(level, theme, breed);
  const onFire = level >= 1;
  const hiding = poke === 'esconde' || poke === 'vigia';
  const label = title ?? (level <= 0 ? t('Gatinho do Study Quest, esperando a ofensiva acender') : onFire ? t('Gato de fogo') : t('Gatinho do Study Quest com a ofensiva acesa'));
  const fill = FILL;
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={label} className={cx('sq-cat shrink-0 overflow-visible', onFire && 'sq-cat-fire', trick && `sq-cat-trick sq-trick-${trick}`, poke && `sq-cat-trick sq-cut-${poke}`, className)}
      style={b && level <= 0 ? { filter: 'saturate(0.35)', opacity: 0.85 } : undefined}>
      {onFire && (
        <g className="sq-cat-flames" aria-hidden>
          <path d="M33 30 C28 18 36 10 34 0 C44 10 46 20 40 30 Z" fill="#ffb703" />
          <path d="M87 30 C92 18 84 10 86 0 C76 10 74 20 80 30 Z" fill="#ffb703" />
          <path d="M100 98 C112 92 110 80 118 74 C116 88 114 98 104 104 Z" fill="#fb8500" />
        </g>
      )}
      {/* Rabo */}
      <g transform={hiding ? 'translate(70 104) scale(1.7) translate(-84 -100)' : undefined}>
      <path className="sq-cat-tail" d="M84 100 C104 100 108 84 102 72 C99 66 94 68 96 74 C100 84 96 92 84 92 Z"
        fill={b?.points ?? c.fur} stroke={c.line} strokeWidth="2.5" strokeLinejoin="round" style={fill} />
      </g>
      {/* Tudo menos o rabo: é o que se esconde quando ele some */}
      <g className="sq-cat-resto">
      {/* Corpo */}
      <path d="M36 106 C30 84 38 66 60 64 C82 66 90 84 84 106 Z" fill={c.fur} stroke={c.line} strokeWidth="2.5" strokeLinejoin="round" style={fill} />
      <path d="M48 104 C46 90 52 80 60 80 C68 80 74 90 72 104 Z" fill={c.belly} style={fill} />
      {/* Patinhas */}
      {b?.patches && <ellipse cx="44" cy="88" rx="7" ry="9" fill={b.patches[0]} />}
      {b?.stripe && <path d="M38 80 L46 82 M37 90 L45 91 M82 80 L74 82 M83 90 L75 91" stroke={b.stripe} strokeWidth="2.5" strokeLinecap="round" />}
      <ellipse cx="50" cy="106" rx="8" ry="5" fill={paw} stroke={c.line} strokeWidth="2.5" style={fill} />
      <ellipse cx="70" cy="106" rx="8" ry="5" fill={paw} stroke={c.line} strokeWidth="2.5" style={fill} />
      <CatHead b={b} c={c} eye={eye} />
      {poke === 'susto' && <ellipse cx="60" cy="63" rx="6" ry="6.5" fill="#7a1f2b" stroke={c.line} strokeWidth="1.5" aria-hidden />}
      {trick && <CatTrickExtras trick={trick} fur={c.fur} line={c.line} />}
      {festive && <CatChristmas line={c.line} />}
      </g>
      {(hiding || poke === 'susto') && <CatBox />}
      {tapTo && <SwatPaw to={tapTo} bases={[{ x: 50, y: 104 }, { x: 70, y: 104 }]} k={0.27} max={95} fur={c.fur} paw={paw} line={c.line} />}
    </svg>
  );
}

const FILL = { transition: 'fill 700ms ease, stroke 700ms ease' };

/** Cores do gatinho pela ofensiva, pelo tema e pela raça. */
function catLook(level: number, theme: 'light' | 'dark', breed?: CatBreed) {
  const b = breed ? breedCatColors(breed, theme) : null;
  const c = b ?? catColors(level, theme);
  const eye = b ? b.eye : level > 0 ? '#2b9348' : theme === 'dark' ? '#f5d547' : '#2b9348';
  return { b, c, eye, paw: b?.points ?? b?.white ?? c.fur };
}

/** A cabeça do Otto: a mesma sentado e andando. */
function CatHead({ b, c, eye }: { b: ReturnType<typeof breedCatColors>; c: ReturnType<typeof catColors>; eye: string }) {
  const fill = FILL;
  return (
    <>
      <path d="M30 44 L32 18 L48 30 Z" fill={b?.points ?? c.fur} stroke={c.line} strokeWidth="2.5" strokeLinejoin="round" style={fill} />
      <path d="M90 44 L88 18 L72 30 Z" fill={b?.points ?? c.fur} stroke={c.line} strokeWidth="2.5" strokeLinejoin="round" style={fill} />
      <path d="M35 36 L36 25 L44 31 Z" fill={c.inner} style={fill} />
      <path d="M85 36 L84 25 L76 31 Z" fill={c.inner} style={fill} />
      {b?.fluffy && <path d="M31 50 L22 54 L30 57 L23 62 L32 62 M89 50 L98 54 L90 57 L97 62 L88 62" fill={c.fur} stroke={c.line} strokeWidth="2" strokeLinejoin="round" />}
      <ellipse cx="60" cy="48" rx="31" ry="25" fill={c.fur} stroke={c.line} strokeWidth="2.5" style={fill} />
      {b && <BreedMarks b={b} />}
      {/* Olhos (piscam); cada olho num grupo para as gracinhas (abrir um olho só) */}
      <g className="sq-cat-eyes">
        <g className="sq-cat-eye-l">
          <ellipse cx="48" cy="47" rx="5" ry="6.5" fill={eye} />
          <ellipse className="sq-cat-pupil" cx="49" cy="46" rx="1.8" ry="4" fill="#111" />
          <circle cx="50" cy="44" r="1.2" fill="#fff" />
        </g>
        <g className="sq-cat-eye-r">
          <ellipse cx="72" cy="47" rx="5" ry="6.5" fill={eye} />
          <ellipse className="sq-cat-pupil" cx="73" cy="46" rx="1.8" ry="4" fill="#111" />
          <circle cx="74" cy="44" r="1.2" fill="#fff" />
        </g>
      </g>
      {/* Nariz, boca e bigodes */}
      <path d="M57 56 L63 56 L60 59.5 Z" fill="#f28482" />
      <path d="M60 59.5 Q57 64 53 62 M60 59.5 Q63 64 67 62" fill="none" stroke={c.line} strokeWidth="1.8" strokeLinecap="round" style={fill} />
      <path d="M40 56 L24 53 M40 60 L25 62 M80 56 L96 53 M80 60 L95 62" stroke={c.line} strokeWidth="1.4" strokeLinecap="round" style={fill} />
    </>
  );
}

/** Perna do Otto andando, com o pé em y = 111 (a mesma linha do chão do gato sentado). */
const leg = (x: number) => `M${x - 8} 84 L${x - 7} 105 Q${x - 7} 111 ${x} 111 L${x + 6} 111 Q${x + 11} 110 ${x + 9} 105 L${x + 8} 84 Z`;

/** O Otto andando de lado, virado para a direita (na trilha). Mesmas cores, raça e gorro do gato sentado. */
export function WalkingCat({ streak = 0, breed, size, festive = isChristmasSeason() }: { streak?: number; breed?: CatBreed; size: number; festive?: boolean }) {
  const { resolved: theme } = useTheme();
  const level = catLevel(streak);
  const { b, c, eye, paw } = catLook(level, theme, breed);
  const edge = { stroke: c.line, strokeWidth: 2.5, strokeLinejoin: 'round' } as const;
  const tail = 'M34 74 C14 72 6 54 15 40 C20 32 29 36 25 45';
  const far = mix(paw, c.line, 0.28);
  return (
    <svg viewBox="0 0 150 120" width={size * 1.25} height={size} aria-hidden="true" className={cx('sq-anda overflow-visible', level >= 1 && 'sq-cat-fire')}
      style={b && level <= 0 ? { filter: 'saturate(0.35)', opacity: 0.85 } : undefined}>
      <g className="sq-anda-rabo" fill="none" strokeLinecap="round">
        <path d={tail} stroke={c.line} strokeWidth="13" />
        <path d={tail} stroke={b?.points ?? c.fur} strokeWidth="8" />
      </g>
      <path className="sq-anda-perna" data-par="b" d={leg(50)} fill={far} {...edge} />
      <path className="sq-anda-perna" d={leg(96)} fill={far} {...edge} />
      <g className="sq-anda-corpo">
        <path d="M26 80 C25 62 42 57 64 58 C88 56 108 60 108 80 C108 95 98 98 84 97 C68 101 52 100 40 98 C30 96 26 90 26 80 Z" fill={c.fur} {...edge} />
        <path d="M42 95 C54 99 74 99 88 95 C80 89 52 89 42 95 Z" fill={c.belly} />
        {b?.patches && <ellipse cx="50" cy="72" rx="12" ry="8" fill={b.patches[0]} />}
        {b?.stripe && <path d="M44 60 L47 70 M55 59 L57 69 M66 59 L67 69" stroke={b.stripe} strokeWidth="2.5" strokeLinecap="round" />}
      </g>
      <path className="sq-anda-perna" d={leg(38)} fill={paw} {...edge} />
      <path className="sq-anda-perna" data-par="b" d={leg(84)} fill={paw} {...edge} />
      <g className="sq-anda-corpo"><g transform="translate(40 -3)">
        {level >= 1 && <g className="sq-cat-flames"><path d="M33 30 C28 18 36 10 34 0 C44 10 46 20 40 30 Z" fill="#ffb703" /><path d="M87 30 C92 18 84 10 86 0 C76 10 74 20 80 30 Z" fill="#ffb703" /></g>}
        <CatHead b={b} c={c} eye={eye} />
        {festive && <CatHat line={c.line} />}
      </g></g>
    </svg>
  );
}

/** A caixa de papelão onde o Otto de corpo inteiro se esconde quando cutucam demais (e o prêmio dele no fim da trilha). */
export function CatBox() {
  return (
    <g className="sq-cat-caixa" stroke="#7a4f24" strokeWidth="2.5" strokeLinejoin="round" aria-hidden>
      <path d="M22 86 L10 77 L16 74 L30 84 Z M98 86 L110 77 L104 74 L90 84 Z" fill="#c68a4b" />
      <rect x="20" y="85" width="80" height="26" rx="2" fill="#dba566" />
      <path d="M53 86.5 H67 V96 H53 Z" fill="#f0cf9b" stroke="none" />
    </g>
  );
}

/** Gorrinho de Natal e cachecol do gatinho pequeno (mesmo viewBox 0 0 120 120). */
function CatChristmas({ line }: { line: string }) {
  return (
    <g className="sq-xmas" aria-hidden>
      {/* Cachecol: volta no pescoço e uma ponta caída na frente */}
      <path d="M68 76 L78 75 L80 97 L69 98 Z" fill="#1f8a4c" stroke={line} strokeWidth="2" strokeLinejoin="round" />
      <path d="M69.5 84 L79 83.5 M70 90 L79.6 89.5" stroke="#f1faee" strokeWidth="2.2" />
      <path d="M37 69 C50 77 70 77 83 69 L84 77 C70 86 50 86 36 77 Z" fill="#1f8a4c" stroke={line} strokeWidth="2" strokeLinejoin="round" />
      <path d="M47 74.5 L46 81.5 M60 76.5 L60 83.5 M73 74.5 L74 81.5" stroke="#f1faee" strokeWidth="2.2" strokeLinecap="round" />
      <CatHat line={line} />
    </g>
  );
}

/** Gorrinho: corpo vermelho caído para a direita, aba branca e pompom. */
function CatHat({ line }: { line: string }) {
  return (
    <g aria-hidden>
      <path d="M41 26 C43 10 58 1 74 3 C85 5 93 13 97 24 C91 19 84 17 79 19 C80 21 80 24 80 26 Z" fill="#e63946" stroke={line} strokeWidth="2" strokeLinejoin="round" />
      <rect x="37" y="22" width="47" height="10" rx="5" fill="#f8f9fa" stroke={line} strokeWidth="2" />
      <circle cx="97" cy="25" r="5.5" fill="#f8f9fa" stroke={line} strokeWidth="2" />
    </g>
  );
}

/** Peças que só aparecem durante uma gracinha: boca do bocejo, ondinhas do ronrom, patinha e linguinha. */
function CatTrickExtras({ trick, fur, line }: { trick: CatTrick; fur: string; line: string }) {
  if (trick === 'nap') {
    return (
      <g className="sq-cat-zz" aria-hidden fill={line} fontWeight="700" fontFamily="inherit">
        <text x="92" y="22" fontSize="13">z</text><text x="101" y="12" fontSize="10">z</text>
      </g>
    );
  }
  if (trick === 'stretch') return <ellipse className="sq-cat-yawn" cx="60" cy="63" rx="5" ry="6" fill="#7a1f2b" stroke={line} strokeWidth="1.5" aria-hidden />;
  if (trick === 'purr') {
    return (
      <g className="sq-cat-purr" aria-hidden fill="none" stroke={line} strokeWidth="2.2" strokeLinecap="round">
        <path d="M18 40 Q12 48 18 56" /><path d="M10 36 Q2 48 10 60" />
        <path d="M102 40 Q108 48 102 56" /><path d="M110 36 Q118 48 110 60" />
      </g>
    );
  }
  if (trick === 'lick') {
    return (
      <g aria-hidden>
        <ellipse className="sq-cat-tongue" cx="60" cy="63" rx="3" ry="3.5" fill="#f28482" />
        <ellipse className="sq-cat-paw" cx="50" cy="106" rx="8" ry="5" fill={fur} stroke={line} strokeWidth="2.5" />
      </g>
    );
  }
  return null;
}

/** Marcas da raça na cabeça (máscara do siamês, focinho branco do frajola, manchas do tricolor, listras). */
function BreedMarks({ b }: { b: NonNullable<ReturnType<typeof breedCatColors>> }) {
  return (
    <g aria-hidden>
      {b.points && <ellipse cx="60" cy="55" rx="15" ry="11" fill={b.points} opacity="0.85" />}
      {b.white && <ellipse cx="60" cy="59" rx="12" ry="8" fill={b.white} />}
      {b.patches && <><ellipse cx="44" cy="37" rx="10" ry="8" fill={b.patches[1]} /><ellipse cx="77" cy="36" rx="8" ry="6" fill={b.patches[0]} /></>}
      {b.stripe && <path d="M52 27 L54 33 M60 25 L60 32 M68 27 L66 33" stroke={b.stripe} strokeWidth="2.5" strokeLinecap="round" />}
    </g>
  );
}
