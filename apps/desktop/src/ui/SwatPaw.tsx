import { swat } from '../lib/swat';

/** O braço do Otto dando um tapinha no ponto `to`. `k` é a grossura (1 no gato grande que espia, menor no de corpo inteiro). */
export function SwatPaw({ to, bases, k, max, fur, paw, line }: {
  to: { x: number; y: number }; bases: { x: number; y: number }[]; k: number; max: number; fur: string; paw: string; line: string;
}) {
  const { base, deg, len } = swat(to, bases, max, 60 * k);
  const tip = -len;
  return (
    <g transform={`translate(${base.x} ${base.y}) rotate(${deg.toFixed(1)}) scale(${k})`} aria-hidden="true" data-tapa="">
      <g className="sq-tapa-braco" strokeLinecap="round" strokeLinejoin="round">
        <path d={`M-23 0 L-20 ${tip / k + 12} M23 0 L20 ${tip / k + 12}`} stroke={line} strokeWidth="6" fill="none" />
        <path d={`M-23 0 L-20 ${tip / k + 12} H20 L23 0 Z`} fill={fur} />
        <ellipse cy={tip / k} rx="34" ry="29" fill={paw} stroke={line} strokeWidth="6" />
        <path d={`M-11 ${tip / k - 24} v13 M11 ${tip / k - 24} v13`} stroke={line} strokeWidth="4.5" fill="none" />
      </g>
      <g transform={`translate(0 ${tip / k})`}>
        <path className="sq-tapa-pow" d="M-46 -20 L-62 -28 M-30 -42 L-40 -58 M0 -50 V-68 M30 -42 L40 -58 M46 -20 L62 -28" stroke="#ffb703" strokeWidth="7" strokeLinecap="round" fill="none" />
      </g>
    </g>
  );
}
