import { useId } from 'react';
import type { CatBreed } from '../lib/catBreeds';
import { cx } from './kit';
import { t } from '../lib/i18n';
import { isChristmasSeason } from '../lib/season';

/**
 * Gatinho 2D do Study Quest (estilo desenho, traço escuro): dorme enrolado na almofada e,
 * com awake, levanta a cabeça, abre os olhos e mostra as cores da raça.
 * startFur: cor enquanto dorme (o gato padrão dorme preto ou branco e acorda laranja).
 * No tema de Natal (lib/season.ts) ganha gorrinho e cachecol, que acompanham a cabeça.
 */
const LINE = '#2A2238';
const ROSA = '#FF8FAB';

export function SleepyCat({ breed, awake, startFur, size = 160, className, title, festive = isChristmasSeason(), cushion = true }: {
  breed: CatBreed; awake: boolean; startFur?: string; size?: number; className?: string; title?: string; festive?: boolean;
  /** Almofada embaixo do gatinho (a tela de descanso tira, porque ele dorme em cima da logo). */
  cushion?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const fur = awake || !startFur ? breed.fur : startFur;
  const show = (on: boolean) => ({ opacity: on ? 1 : 0 });
  const colorT = { transition: 'fill 900ms ease, opacity 600ms ease' };
  const pattern = awake || !startFur ? 1 : 0;
  const points = breed.points ?? fur;
  const bodyClip = `sqc-body-${uid}`;
  const headClip = `sqc-head-${uid}`;
  const label = title ?? (awake ? t('Gatinho {raca} acordado', { raca: t(breed.label) }) : t('Gatinho dormindo'));
  const tail = (d: string, color: string, on: boolean) => (
    <g style={{ ...show(on), transition: 'opacity 450ms ease' }}>
      <path d={d} fill="none" stroke={LINE} strokeWidth={34} strokeLinecap="round" />
      <path d={d} fill="none" stroke={color} strokeWidth={22} strokeLinecap="round" style={colorT} />
    </g>
  );
  return (
    <svg viewBox="30 150 560 395" width={size} height={(size * 395) / 560} role="img" aria-label={label}
      className={cx('sq-sleepy shrink-0 overflow-visible', awake && 'sq-sleepy-awake', className)}>
      <defs>
        <clipPath id={bodyClip}><ellipse cx="270" cy="370" rx="149" ry="79" /></clipPath>
        <clipPath id={headClip}><ellipse cx="0" cy="0" rx="79" ry="67" /></clipPath>
      </defs>
      {/* Almofada */}
      {cushion && <>
        <ellipse cx="300" cy="478" rx="235" ry="58" fill="#B9A7F5" stroke={LINE} strokeWidth="6" />
        <ellipse cx="300" cy="470" rx="205" ry="40" fill="none" stroke="#9D88E8" strokeWidth="4" />
      </>}
      {/* Rabo levantado (acordado) fica atrás do corpo */}
      <g className="sq-sleepy-tail-up">{tail('M135 400 C55 380 60 250 110 215', points, awake)}</g>
      {/* Corpo */}
      <g className="sq-sleepy-body">
        <ellipse cx="270" cy="370" rx="152" ry="82" fill={fur} stroke={LINE} strokeWidth="6" style={colorT} />
        <g clipPath={`url(#${bodyClip})`} style={{ opacity: pattern, transition: 'opacity 900ms ease' }}>
          {breed.stripe && [215, 255, 295].map((x) => (
            <path key={x} d={`M${x} 283 C${x - 8} 308 ${x + 4} 322 ${x - 4} 334`} fill="none" stroke={breed.stripe} strokeWidth="9" strokeLinecap="round" />
          ))}
          {breed.white && <ellipse cx="370" cy="420" rx="70" ry="60" fill={breed.white} />}
          {breed.patches && <>
            <ellipse cx="190" cy="320" rx="70" ry="48" fill={breed.patches[0]} />
            <ellipse cx="290" cy="300" rx="55" ry="38" fill={breed.patches[1]} />
            <ellipse cx="160" cy="420" rx="45" ry="30" fill={breed.patches[1]} />
          </>}
        </g>
      </g>
      {/* Rabo enrolado (dormindo) fica na frente */}
      {tail('M130 425 C60 480 180 500 330 470', points, !awake)}
      {/* Cabeça */}
      <g className="sq-sleepy-head">
        {breed.fluffy && (
          <g style={colorT}>
            {[25, 60, 90, 120, 155].map((a) => {
              const r = (a * Math.PI) / 180;
              return <circle key={a} cx={Math.round(Math.cos(r) * 66)} cy={Math.round(Math.sin(r) * 58)} r="22" fill={fur} stroke={LINE} strokeWidth="5" style={colorT} />;
            })}
          </g>
        )}
        {[-1, 1].map((sx) => (
          <g key={sx} transform={`rotate(${sx * 6.9})`} className={sx === 1 ? 'sq-sleepy-ear' : undefined}>
            <path d={`M${sx * 62} -28 L${sx * 50} -100 L${sx * 8} -62 Z`} fill={breed.points && pattern ? breed.points : fur} stroke={LINE} strokeWidth="6" strokeLinejoin="round" style={colorT} />
            <path d={`M${sx * 52} -42 L${sx * 46} -82 L${sx * 22} -60 Z`} fill={ROSA} />
          </g>
        ))}
        <ellipse cx="0" cy="0" rx="82" ry="70" fill={fur} stroke={LINE} strokeWidth="6" style={colorT} />
        <g clipPath={`url(#${headClip})`} style={{ opacity: pattern, transition: 'opacity 900ms ease' }}>
          {breed.stripe && [-18, 0, 18].map((x) => <path key={x} d={`M${x} -72 L${x * 0.8} -50`} stroke={breed.stripe} strokeWidth="8" strokeLinecap="round" />)}
          {breed.points && <ellipse cx="0" cy="24" rx="44" ry="38" fill={breed.points} />}
          {breed.white && <ellipse cx="0" cy="40" rx="52" ry="40" fill={breed.white} />}
          {breed.patches && <ellipse cx="-50" cy="-30" rx="45" ry="40" fill={breed.patches[0]} />}
        </g>
        {/* Olhos: fechados dormindo, abertos acordado */}
        <g style={{ ...show(!awake), transition: 'opacity 200ms ease' }}>
          {[-32, 32].map((ex) => <path key={ex} d={`M${ex - 15} 0 C${ex - 8} 11 ${ex + 8} 11 ${ex + 15} 0`} fill="none" stroke={breed.points || fur === '#2E2D3A' ? '#D8D2EA' : LINE} strokeWidth="5" strokeLinecap="round" />)}
        </g>
        <g className="sq-sleepy-eyes" style={{ ...show(awake), transition: 'opacity 250ms ease 250ms' }}>
          {[-32, 32].map((ex, i) => (
            <g key={ex}>
              <ellipse cx={ex} cy="2" rx="15" ry="19" fill={breed.eye} stroke={LINE} strokeWidth="4" />
              <ellipse cx={ex + (i ? 1 : -1)} cy="3" rx="7" ry="15" fill={LINE} />
              <circle cx={ex - 4} cy="-5" r="4.5" fill="#fff" />
            </g>
          ))}
          {[-52, 52].map((x) => <ellipse key={x} cx={x} cy="26" rx="13" ry="8" fill={ROSA} opacity="0.55" />)}
        </g>
        <path d="M-8 18 L8 18 L0 27 Z" fill={ROSA} />
        <path d="M0 27 C-2 36 -12 38 -16 32 M0 27 C2 36 12 38 16 32" fill="none" stroke={LINE} strokeWidth="4" strokeLinecap="round" />
        <path d="M-58 22 L-100 12 M-58 25 L-100 22 M58 22 L100 12 M58 25 L100 22" stroke={breed.points || fur === '#2E2D3A' ? '#D8D2EA' : LINE} strokeWidth="3" strokeLinecap="round" />
        {festive && (
          <g className="sq-xmas" aria-hidden>
            {/* Cachecol: volta no pescoço e uma ponta caída */}
            <path d="M18 74 L46 70 L54 124 L26 128 Z" fill="#1f8a4c" stroke={LINE} strokeWidth="5" strokeLinejoin="round" />
            <path d="M23 94 L49 90 M26 110 L52 106" stroke="#F1FAEE" strokeWidth="6" />
            <path d="M-70 46 C-34 74 34 74 70 46 L72 70 C34 100 -34 100 -72 70 Z" fill="#1f8a4c" stroke={LINE} strokeWidth="5" strokeLinejoin="round" />
            <path d="M-44 63 L-46 82 M0 71 L0 90 M44 63 L46 82" stroke="#F1FAEE" strokeWidth="6" strokeLinecap="round" />
            {/* Gorrinho: corpo vermelho caído para a direita, aba branca e pompom */}
            <path d="M-56 -60 C-50 -118 0 -148 52 -134 C82 -126 104 -104 114 -78 C98 -92 82 -98 68 -94 C68 -82 64 -70 60 -60 Z" fill="#E63946" stroke={LINE} strokeWidth="6" strokeLinejoin="round" />
            <rect x="-66" y="-74" width="134" height="26" rx="13" fill="#F8F9FA" stroke={LINE} strokeWidth="6" />
            <circle cx="114" cy="-78" r="15" fill="#F8F9FA" stroke={LINE} strokeWidth="6" />
          </g>
        )}
      </g>
      {/* Patinhas */}
      {[350, 400].map((px) => (
        <g key={px}>
          <ellipse cx={px} cy="446" rx="26" ry="16" fill={breed.white && pattern ? breed.white : breed.points && pattern ? breed.points : fur} stroke={LINE} strokeWidth="5" style={colorT} />
          <path d={`M${px - 7} 436 L${px - 7} 446 M${px + 7} 436 L${px + 7} 446`} stroke={LINE} strokeWidth="3" strokeLinecap="round" />
        </g>
      ))}
      {/* Zzz */}
      <g className="sq-sleepy-z" style={{ ...show(!awake), transition: 'opacity 300ms ease' }} aria-hidden>
        <text x="455" y="320" fontSize="26" fontWeight="800" fill="#8F7BFF" stroke={LINE} strokeWidth="2">Z</text>
        <text x="480" y="285" fontSize="34" fontWeight="800" fill="#8F7BFF" stroke={LINE} strokeWidth="2">Z</text>
        <text x="510" y="240" fontSize="42" fontWeight="800" fill="#8F7BFF" stroke={LINE} strokeWidth="2">Z</text>
      </g>
    </svg>
  );
}
