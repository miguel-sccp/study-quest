import { useTheme } from '../lib/theme';
import { cx } from './kit';
import { catColors, catLevel } from '../lib/cat';
import { t } from '../lib/i18n';

export { catColors, catLevel, FIRE_CAT_DAYS } from '../lib/cat';

/**
 * Gatinho do Study Quest (versão provisória, até chegar o desenho do Miguel).
 * Ofensiva apagada: preto no tema escuro, branco no tema claro.
 * Ofensiva acesa: laranja, mais forte quanto maior a ofensiva; com 30 dias ou mais vira o gato de fogo.
 */

export function Cat({ streak = 0, level: forced, size = 72, theme: forcedTheme, className, title }: {
  streak?: number; level?: number; size?: number; theme?: 'light' | 'dark'; className?: string; title?: string;
}) {
  const { resolved } = useTheme();
  const theme = forcedTheme ?? resolved;
  const level = forced ?? catLevel(streak);
  const c = catColors(level, theme);
  const onFire = level >= 1;
  const label = title ?? (level <= 0 ? t('Gatinho do Study Quest, esperando a ofensiva acender') : onFire ? t('Gato de fogo') : t('Gatinho do Study Quest com a ofensiva acesa'));
  const fill = { transition: 'fill 700ms ease, stroke 700ms ease' };
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} role="img" aria-label={label} className={cx('sq-cat shrink-0 overflow-visible', onFire && 'sq-cat-fire', className)}>
      {onFire && (
        <g className="sq-cat-flames" aria-hidden>
          <path d="M33 30 C28 18 36 10 34 0 C44 10 46 20 40 30 Z" fill="#ffb703" />
          <path d="M87 30 C92 18 84 10 86 0 C76 10 74 20 80 30 Z" fill="#ffb703" />
          <path d="M100 98 C112 92 110 80 118 74 C116 88 114 98 104 104 Z" fill="#fb8500" />
        </g>
      )}
      {/* Rabo */}
      <path className="sq-cat-tail" d="M84 100 C104 100 108 84 102 72 C99 66 94 68 96 74 C100 84 96 92 84 92 Z"
        fill={c.fur} stroke={c.line} strokeWidth="2.5" strokeLinejoin="round" style={fill} />
      {/* Corpo */}
      <path d="M36 106 C30 84 38 66 60 64 C82 66 90 84 84 106 Z" fill={c.fur} stroke={c.line} strokeWidth="2.5" strokeLinejoin="round" style={fill} />
      <path d="M48 104 C46 90 52 80 60 80 C68 80 74 90 72 104 Z" fill={c.belly} style={fill} />
      {/* Patinhas */}
      <ellipse cx="50" cy="106" rx="8" ry="5" fill={c.fur} stroke={c.line} strokeWidth="2.5" style={fill} />
      <ellipse cx="70" cy="106" rx="8" ry="5" fill={c.fur} stroke={c.line} strokeWidth="2.5" style={fill} />
      {/* Cabeça e orelhas */}
      <path d="M30 44 L32 18 L48 30 Z" fill={c.fur} stroke={c.line} strokeWidth="2.5" strokeLinejoin="round" style={fill} />
      <path d="M90 44 L88 18 L72 30 Z" fill={c.fur} stroke={c.line} strokeWidth="2.5" strokeLinejoin="round" style={fill} />
      <path d="M35 36 L36 25 L44 31 Z" fill={c.inner} style={fill} />
      <path d="M85 36 L84 25 L76 31 Z" fill={c.inner} style={fill} />
      <ellipse cx="60" cy="48" rx="31" ry="25" fill={c.fur} stroke={c.line} strokeWidth="2.5" style={fill} />
      {/* Olhos (piscam) */}
      <g className="sq-cat-eyes">
        <ellipse cx="48" cy="47" rx="5" ry="6.5" fill={level > 0 ? '#2b9348' : theme === 'dark' ? '#f5d547' : '#2b9348'} />
        <ellipse cx="72" cy="47" rx="5" ry="6.5" fill={level > 0 ? '#2b9348' : theme === 'dark' ? '#f5d547' : '#2b9348'} />
        <ellipse cx="49" cy="46" rx="1.8" ry="4" fill="#111" />
        <ellipse cx="73" cy="46" rx="1.8" ry="4" fill="#111" />
        <circle cx="50" cy="44" r="1.2" fill="#fff" />
        <circle cx="74" cy="44" r="1.2" fill="#fff" />
      </g>
      {/* Nariz, boca e bigodes */}
      <path d="M57 56 L63 56 L60 59.5 Z" fill="#f28482" />
      <path d="M60 59.5 Q57 64 53 62 M60 59.5 Q63 64 67 62" fill="none" stroke={c.line} strokeWidth="1.8" strokeLinecap="round" style={fill} />
      <path d="M40 56 L24 53 M40 60 L25 62 M80 56 L96 53 M80 60 L95 62" stroke={c.line} strokeWidth="1.4" strokeLinecap="round" style={fill} />
    </svg>
  );
}
