import { useMemo, type ReactNode } from 'react';
import { ArrowDown, ArrowRight } from 'lucide-react';
import { graphWindow, parseFigure, rightTriangleSides, type Figure } from '@sq/core';
import { figureAlt, figureNumber as n } from '../lib/figureText';
import { useLang } from '../lib/i18n';
import { Sprite, spriteFor } from './FigureSprites';
import { cx } from './kit';

/** Traço, preenchimento e "?" das figuras. O azul não é usado para certo nem errado. */
const INK = 'var(--color-ink-100)';
const SOFT = 'var(--color-ink-400)';
const GRID = 'var(--color-ink-700)';
const BLUE = 'var(--color-info-400)';
const FILL = 'color-mix(in srgb, var(--color-info-400) 20%, transparent)';
const ASK = 'var(--color-xp-400)';

type Of<K extends Figure['kind']> = Extract<Figure, { kind: K }>;

/**
 * Imagem da questão, desenhada a partir dos dados. Lê os dados de novo antes de desenhar: a trilha pode ter
 * vindo de outra pessoa, e dado estranho some em vez de quebrar a tela.
 */
export function QuestionFigure({ figure }: { figure: unknown }) {
  useLang();
  const f = useMemo(() => parseFigure(figure), [figure]);
  if (!f) return null;
  return (
    <div role="img" aria-label={figureAlt(f)} data-figure={f.kind} className="sq-figura">
      <div aria-hidden="true" className="w-full">{draw(f)}</div>
    </div>
  );
}

function draw(f: Figure): ReactNode {
  switch (f.kind) {
    case 'chart': return <Chart f={f} />;
    case 'graph': return <Graph f={f} />;
    case 'right_triangle': return <RightTriangle f={f} />;
    case 'angles': return <Angles f={f} />;
    case 'rectangle': return <Rectangle f={f} />;
    case 'circle': return <Circle f={f} />;
    case 'fraction': return <Fraction f={f} />;
    case 'number_line': return <NumberLine f={f} />;
    case 'circuit': return <Circuit f={f} />;
    case 'forces': return <Forces f={f} />;
    case 'chain': return f.loop ? <Cycle f={f} /> : <Chain f={f} />;
    case 'timeline': return <Timeline f={f} />;
    case 'atom': return <Atom f={f} />;
  }
}

function Svg({ w, h, max = w * 1.25, children }: { w: number; h: number; max?: number; children: ReactNode }) {
  return <svg viewBox={`0 0 ${w} ${h}`} className="mx-auto block h-auto w-full" style={{ maxWidth: max }}>{children}</svg>;
}

/** Texto da figura; o fundo atrás das letras deixa ler por cima de linha. */
function T({ x, y, children, size = 15, anchor = 'middle', color = INK, bold = true }: { x: number; y: number; children: ReactNode; size?: number; anchor?: 'start' | 'middle' | 'end'; color?: string; bold?: boolean }) {
  return <text x={x} y={y} dy="0.35em" textAnchor={anchor} fontSize={size} fontWeight={bold ? 650 : 500} fill={color} stroke="var(--color-ink-850)" strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">{children}</text>;
}
/** Uma medida, ou "?" na cor de destaque quando é o que a questão pede. */
function Measure({ v, unit, x, y, anchor }: { v: number | null; unit?: string; x: number; y: number; anchor?: 'start' | 'middle' | 'end' }) {
  return v == null ? <T x={x} y={y} anchor={anchor} size={22} color={ASK}>?</T> : <T x={x} y={y} anchor={anchor}>{n(v)}{unit === '°' ? '°' : unit ? ` ${unit}` : ''}</T>;
}

// ── Gráficos ─────────────────────────────────────────────────────────────────

function Chart({ f }: { f: Of<'chart'> }) {
  const top = Math.max(...f.data.map((d) => d.value));
  const step = 340 / f.data.length;
  const fitsBelow = f.data.every((d) => d.label.length * 7.6 <= step - 4);
  const title = <div className="mb-3 text-center text-[15px] font-semibold leading-snug text-ink-100">{f.title}{f.unit && <span className="font-medium text-ink-400"> ({f.unit})</span>}</div>;
  // Nome comprido não cabe embaixo da barra: as barras deitam e o nome fica em cima de cada uma.
  if (!fitsBelow) {
    return (
      <div className="mx-auto max-w-[460px]">
        {title}
        <div className="space-y-2.5">
          {f.data.map((d) => (
            <div key={d.label}>
              <div className="mb-1 text-[14px] font-medium leading-tight text-ink-200">{d.label}</div>
              <div className="flex items-center gap-2">
                <div className="h-5 rounded-r-[4px]" style={{ width: `${(d.value / top) * 84}%`, minWidth: 2, background: BLUE }} />
                <span className="text-[15px] font-semibold tabular-nums text-ink-100">{n(d.value)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  const y = (v: number) => 168 - (v / top) * 136;
  const cxOf = (i: number) => 10 + step * (i + 0.5);
  const bar = Math.min(46, step * 0.62);
  return (
    <div>
      {title}
      <Svg w={360} h={198} max={460}>
        {f.style === 'line' && <polyline points={f.data.map((d, i) => `${cxOf(i)},${y(d.value)}`).join(' ')} fill="none" stroke={BLUE} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />}
        {f.data.map((d, i) => {
          const h = 168 - y(d.value);
          return (
            <g key={d.label}>
              {f.style === 'bars'
                ? h > 0 && <path d={`M${cxOf(i) - bar / 2} 168v${-Math.max(0, h - 4)}q0-${Math.min(4, h)} 4-${Math.min(4, h)}h${bar - 8}q4 0 4 ${Math.min(4, h)}v${Math.max(0, h - 4)}z`} fill={BLUE} />
                : <circle cx={cxOf(i)} cy={y(d.value)} r={5} fill={BLUE} stroke="var(--color-ink-850)" strokeWidth={2} />}
              <T x={cxOf(i)} y={y(d.value) - 14}>{n(d.value)}</T>
              <T x={cxOf(i)} y={185} size={13} color="var(--color-ink-300)" bold={false}>{d.label}</T>
            </g>
          );
        })}
        <path d="M6 168h348" stroke="var(--color-ink-500)" strokeWidth={1.5} />
      </Svg>
    </div>
  );
}

function Graph({ f }: { f: Of<'graph'> }) {
  const { x: [x0, x1], y: [y0, y1] } = graphWindow(f);
  const w = 310;
  // Quadrados iguais quando dá; plano muito alto ou muito largo estica até um limite.
  const h = Math.max(190, Math.min(290, (w * (y1 - y0)) / (x1 - x0)));
  const px = (x: number) => 10 + ((x - x0) / (x1 - x0)) * w;
  const py = (y: number) => 10 + ((y1 - y) / (y1 - y0)) * h;
  const every = (span: number, size: number) => (size / span >= 20 ? 1 : size / span >= 10 ? 2 : 5);
  const ex = every(x1 - x0, w);
  const ey = every(y1 - y0, h);
  const ints = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const curve = Array.from({ length: 121 }, (_, i) => x0 + ((x1 - x0) * i) / 120).map((x) => `${px(x).toFixed(1)},${py(f.a * x * x + f.b * x + f.c).toFixed(1)}`).join(' ');
  const clip = `sq-g${[f.a, f.b, f.c].join('_').replace(/[^\d_]/g, 'm')}`;
  return (
    <Svg w={w + 20} h={h + 20} max={400}>
      <clipPath id={clip}><rect x={10} y={10} width={w} height={h} /></clipPath>
      {ints(x0, x1).map((x) => <path key={x} d={`M${px(x)} 10v${h}`} stroke={GRID} strokeWidth={1} />)}
      {ints(y0, y1).map((y) => <path key={y} d={`M10 ${py(y)}h${w}`} stroke={GRID} strokeWidth={1} />)}
      <path d={`M10 ${py(0)}h${w + 4}m-7-5l7 5-7 5M${px(0)} ${h + 10}V6m-5 7l5-7 5 7`} fill="none" stroke={SOFT} strokeWidth={1.8} />
      <polyline points={curve} fill="none" stroke={BLUE} strokeWidth={3} strokeLinejoin="round" clipPath={`url(#${clip})`} />
      {ints(x0 + 1, x1 - 1).filter((x) => x && x % ex === 0).map((x) => <T key={x} x={px(x)} y={py(0) + 13} size={12} color="var(--color-ink-300)" bold={false}>{n(x)}</T>)}
      {ints(y0 + 1, y1 - 1).filter((y) => y && y % ey === 0).map((y) => <T key={y} x={px(0) - 7} y={py(y)} size={12} anchor="end" color="var(--color-ink-300)" bold={false}>{n(y)}</T>)}
      <T x={px(0) - 8} y={py(0) + 12} size={12} color="var(--color-ink-300)" bold={false}>0</T>
      <T x={w + 4} y={py(0) - 13} size={14} color={SOFT}>x</T>
      <T x={px(0) + 13} y={16} size={14} color={SOFT}>y</T>
    </Svg>
  );
}

function NumberLine({ f }: { f: Of<'number_line'> }) {
  const px = (v: number) => 24 + ((v - f.from) / (f.to - f.from)) * 312;
  const span = f.to - f.from;
  const every = span <= 11 ? 1 : 2;
  const ticks = Array.from({ length: span + 1 }, (_, i) => f.from + i);
  return (
    <Svg w={360} h={92} max={520}>
      <path d="M6 52h348m-8-5l8 5-8 5M14 47l-8 5 8 5" fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      {ticks.map((v) => <g key={v}><path d={`M${px(v)} 45v14`} stroke={INK} strokeWidth={v === 0 ? 2.6 : 1.5} />{(v % every === 0) && <T x={px(v)} y={74} size={13} bold={false} color="var(--color-ink-300)">{n(v)}</T>}</g>)}
      {f.points.map((p) => <g key={p.label}><circle cx={px(p.value)} cy={52} r={6.5} fill={BLUE} stroke="var(--color-ink-850)" strokeWidth={2} /><T x={px(p.value)} y={26} size={17}>{p.label}</T></g>)}
    </Svg>
  );
}

// ── Geometria ────────────────────────────────────────────────────────────────

function RightTriangle({ f }: { f: Of<'right_triangle'> }) {
  const [a, b] = rightTriangleSides(f)!;
  const k = Math.min(230 / a, 150 / b);
  const w = a * k;
  const h = b * k;
  const x = (360 - w) / 2 + 14;
  const y = 18;
  const sq = Math.min(14, w / 3, h / 3);
  // O rótulo da hipotenusa sai do meio dela, para fora do triângulo.
  const len = Math.hypot(w, h);
  return (
    <Svg w={360} h={h + 54} max={430}>
      <path d={`M${x} ${y}v${h}h${w}z`} fill={FILL} stroke={BLUE} strokeWidth={2.6} strokeLinejoin="round" />
      <path d={`M${x} ${y + h - sq}h${sq}v${sq}`} fill="none" stroke={INK} strokeWidth={1.6} />
      <Measure v={f.legs[1]} unit={f.unit} x={x - 10} y={y + h / 2} anchor="end" />
      <Measure v={f.legs[0]} unit={f.unit} x={x + w / 2} y={y + h + 18} />
      <Measure v={f.hyp} unit={f.unit} x={x + w / 2 + (h / len) * 12} y={y + h / 2 - (w / len) * 14} anchor="start" />
    </Svg>
  );
}

function Angles({ f }: { f: Of<'angles'> }) {
  const known = f.values.reduce<number>((s, v) => s + (v ?? 0), 0);
  const [A, B, C] = f.values.map((v) => v ?? 180 - known) as [number, number, number];
  const rad = (d: number) => (d * Math.PI) / 180;
  // A e B na base, C em cima.
  const ratio = Math.sin(rad(B)) / Math.sin(rad(C)); // lado AC para base 1
  const cxU = ratio * Math.cos(rad(A));
  const cyU = ratio * Math.sin(rad(A));
  const left = Math.min(0, cxU);
  const width = Math.max(1, cxU) - left;
  const k = Math.min(300 / width, 190 / cyU);
  const h = cyU * k;
  const ox = (360 - width * k) / 2 - left * k;
  const p: [number, number][] = [[ox, h + 14], [ox + k, h + 14], [ox + cxU * k, 14]];
  const mid = [(p[0]![0] + p[1]![0] + p[2]![0]) / 3, (p[0]![1] + p[1]![1] + p[2]![1]) / 3];
  const deg = [A, B, C];
  return (
    <Svg w={360} h={h + 28} max={430}>
      <path d={`M${p.map((q) => q.join(' ')).join('L')}z`} fill={FILL} stroke={BLUE} strokeWidth={2.6} strokeLinejoin="round" />
      {p.map((q, i) => {
        const [u, v] = [p[(i + 1) % 3]!, p[(i + 2) % 3]!];
        const dir = (t: [number, number]) => { const L = Math.hypot(t[0] - q[0], t[1] - q[1]); return [(t[0] - q[0]) / L, (t[1] - q[1]) / L] as const; };
        const [du, dv] = [dir(u), dir(v)];
        const r = 22;
        const sweep = du[0] * dv[1] - du[1] * dv[0] > 0 ? 1 : 0;
        const bis = [du[0] + dv[0], du[1] + dv[1]];
        const L = Math.hypot(bis[0]!, bis[1]!) || 1;
        // Quanto mais fechado o ângulo, mais para dentro vai o número.
        const far = Math.min(Math.hypot(mid[0]! - q[0], mid[1]! - q[1]) + 6, Math.max(40, 15 / Math.sin(rad(deg[i]! / 2)) + 6));
        return (
          <g key={i}>
            <path d={`M${q[0] + du[0] * r} ${q[1] + du[1] * r}A${r} ${r} 0 0 ${sweep} ${q[0] + dv[0] * r} ${q[1] + dv[1] * r}`} fill="none" stroke={f.values[i] == null ? ASK : INK} strokeWidth={2} />
            <Measure v={f.values[i]!} unit="°" x={q[0] + (bis[0]! / L) * far} y={q[1] + (bis[1]! / L) * far} />
          </g>
        );
      })}
    </Svg>
  );
}

function Rectangle({ f }: { f: Of<'rectangle'> }) {
  const k = Math.min(250 / f.width, 150 / f.height);
  const w = f.width * k;
  const h = f.height * k;
  const x = (360 - w) / 2 - 16;
  return (
    <Svg w={360} h={h + 48} max={430}>
      <rect x={x} y={12} width={w} height={h} fill={FILL} stroke={BLUE} strokeWidth={2.6} strokeLinejoin="round" />
      {[[x, 12, 1, 1], [x + w, 12, -1, 1], [x, 12 + h, 1, -1], [x + w, 12 + h, -1, -1]].map(([a, b, sx, sy], i) => <path key={i} d={`M${a! + sx! * 9} ${b}v${sy! * 9}h${-sx! * 9}`} fill="none" stroke={INK} strokeWidth={1.4} />)}
      <Measure v={f.width} unit={f.unit} x={x + w / 2} y={h + 32} />
      <Measure v={f.height} unit={f.unit} x={x + w + 10} y={12 + h / 2} anchor="start" />
    </Svg>
  );
}

function Circle({ f }: { f: Of<'circle'> }) {
  return (
    <Svg w={360} h={196} max={400}>
      <circle cx={180} cy={98} r={86} fill={FILL} stroke={BLUE} strokeWidth={2.6} />
      <path d={f.radius ? 'M180 98h86' : 'M94 98h172'} stroke={INK} strokeWidth={2} />
      <circle cx={180} cy={98} r={3.6} fill={INK} />
      <Measure v={f.radius ?? f.diameter!} unit={f.unit} x={f.radius ? 223 : 180} y={82} />
    </Svg>
  );
}

function Fraction({ f }: { f: Of<'fraction'> }) {
  if (f.total > 8) {
    const w = 336 / f.total;
    return (
      <Svg w={360} h={76} max={480}>
        {Array.from({ length: f.total }, (_, i) => <rect key={i} x={12 + i * w} y={10} width={w} height={56} fill={i < f.filled ? BLUE : 'var(--color-ink-900)'} stroke={INK} strokeWidth={2} />)}
      </Svg>
    );
  }
  const at = (i: number) => { const a = (i / f.total) * 2 * Math.PI - Math.PI / 2; return `${(110 + 88 * Math.cos(a)).toFixed(2)} ${(98 + 88 * Math.sin(a)).toFixed(2)}`; };
  return (
    <Svg w={220} h={196} max={240}>
      {Array.from({ length: f.total }, (_, i) => <path key={i} d={`M110 98L${at(i)}A88 88 0 0 1 ${at(i + 1)}z`} fill={i < f.filled ? BLUE : 'var(--color-ink-900)'} stroke={INK} strokeWidth={2} strokeLinejoin="round" />)}
    </Svg>
  );
}

// ── Física e química ─────────────────────────────────────────────────────────

const ZIG = 'l4-9 8 18 8-18 8 18 8-18 8 18 4-9';

function Circuit({ f }: { f: Of<'circuit'> }) {
  const battery = (
    <g>
      <path d="M40 82h28M46 98h16" stroke={INK} strokeWidth={3} strokeLinecap="round" />
      <T x={30} y={80} size={13} color={SOFT}>+</T>
      {f.volts != null && <T x={74} y={90} anchor="start">{n(f.volts)} V</T>}
    </g>
  );
  if (f.mode === 'parallel') {
    const xs = f.ohms.length === 2 ? [190, 290] : [150, 226, 302];
    return (
      <Svg w={360} h={184} max={440}>
        <path d={`M54 82V24H${xs.at(-1)}M54 98v62H${xs.at(-1)}`} fill="none" stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
        {xs.map((x, i) => (
          <g key={x}>
            <path d={`M${x} 24v44M${x} 116v44`} stroke={INK} strokeWidth={2.2} />
            <path d={`M${x} 68l-9 4 18 8-18 8 18 8-18 8 18 8-9 4`} fill="none" stroke={BLUE} strokeWidth={2.8} strokeLinejoin="round" />
            <T x={x + 14} y={92} anchor="start">{n(f.ohms[i]!)} Ω</T>
            {i < xs.length - 1 && <><circle cx={x} cy={24} r={3.6} fill={INK} /><circle cx={x} cy={160} r={3.6} fill={INK} /></>}
          </g>
        ))}
        {battery}
      </Svg>
    );
  }
  // Em série: em cima, à direita e embaixo, no mesmo fio.
  const [r1, r2, r3] = f.ohms;
  return (
    <Svg w={360} h={196} max={440}>
      <path d={`M54 82V34h94M196 34h112${r2 != null ? 'v38M308 120v42' : 'v128'}${r3 != null ? 'H204M156 162H54V98' : 'H54V98'}`} fill="none" stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
      <path d={`M148 34${ZIG}`} fill="none" stroke={BLUE} strokeWidth={2.8} strokeLinejoin="round" />
      <T x={172} y={12}>{n(r1!)} Ω</T>
      {r2 != null && <><path d="M308 72l-9 4 18 8-18 8 18 8-18 8 18 8-9 4" fill="none" stroke={BLUE} strokeWidth={2.8} strokeLinejoin="round" /><T x={292} y={96} anchor="end">{n(r2)} Ω</T></>}
      {r3 != null && <><path d={`M156 162${ZIG}`} fill="none" stroke={BLUE} strokeWidth={2.8} strokeLinejoin="round" /><T x={180} y={184}>{n(r3)} Ω</T></>}
      {battery}
    </Svg>
  );
}

function Forces({ f }: { f: Of<'forces'> }) {
  const big = Math.max(f.right, f.left);
  const len = (v: number) => 34 + (v / big) * 66;
  const arrow = (x: number, d: 1 | -1, v: number) => v > 0 && (
    <g>
      <path d={`M${x} 74h${d * len(v)}m${-d * 11} -8l${d * 11} 8l${-d * 11} 8`} fill="none" stroke={d > 0 ? BLUE : 'var(--color-boss-400)'} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      <T x={x + (d * len(v)) / 2} y={50}>{n(v)} N</T>
    </g>
  );
  return (
    <Svg w={360} h={134} max={460}>
      <rect x={142} y={40} width={76} height={68} rx={4} fill={FILL} stroke={INK} strokeWidth={2.2} />
      {f.mass != null && <T x={180} y={75}>{n(f.mass)} kg</T>}
      <path d="M20 109h320" stroke={INK} strokeWidth={2.2} />
      {Array.from({ length: 16 }, (_, i) => <path key={i} d={`M${34 + i * 20} 110l-9 11`} stroke={SOFT} strokeWidth={1.4} />)}
      {arrow(218, 1, f.right)}
      {arrow(142, -1, f.left)}
    </Svg>
  );
}

function Atom({ f }: { f: Of<'atom'> }) {
  const r = (i: number) => 40 + i * 22;
  const R = r(f.shells.length - 1) + 12;
  return (
    <Svg w={R * 2} h={R * 2} max={R * 2.1}>
      {f.shells.map((count, i) => (
        <g key={i}>
          <circle cx={R} cy={R} r={r(i)} fill="none" stroke={SOFT} strokeWidth={1.5} />
          {Array.from({ length: count }, (_, e) => {
            // Em pares, como nos livros; cada camada começa um pouco girada.
            const slots = i === 0 ? 2 : 8;
            const a = ((e * (slots === 8 ? 3 : 1)) % slots) * ((2 * Math.PI) / slots) - Math.PI / 2 + i * 0.32;
            return <circle key={e} cx={R + r(i) * Math.cos(a)} cy={R + r(i) * Math.sin(a)} r={6} fill={BLUE} stroke="var(--color-ink-850)" strokeWidth={2} />;
          })}
        </g>
      ))}
      <circle cx={R} cy={R} r={24} fill="var(--color-xp-500)" />
      <text x={R} y={R} dy="0.36em" textAnchor="middle" fontSize={20} fontWeight={750} fill="#241a02">{f.hideName ? '?' : f.symbol}</text>
    </Svg>
  );
}

// ── Esquemas ─────────────────────────────────────────────────────────────────

/** Um item do esquema: o desenho, se houver um com esse nome, e o texto. O escondido é só "?". */
function Node({ text, hidden }: { text: string; hidden: boolean }) {
  const art = hidden ? null : spriteFor(text);
  return (
    <div className="flex min-w-0 flex-col items-center justify-center gap-1.5 text-center">
      {hidden
        ? <span className="grid size-14 shrink-0 place-items-center rounded-xl border-2 border-dashed text-[26px] font-bold leading-none" style={{ borderColor: ASK, color: ASK }}>?</span>
        : art && <Sprite id={art} className="size-14 shrink-0" />}
      {!hidden && <span className={cx('text-[14px] font-semibold leading-tight text-ink-100', !art && 'rounded-lg border border-ink-600 bg-ink-900 px-3 py-2')}>{text}</span>}
    </div>
  );
}

function Chain({ f }: { f: Of<'chain'> }) {
  // Numa linha só quando os nomes cabem inteiros no celular; senão vira uma coluna, de cima para baixo.
  const tall = f.items.reduce((w, x, i) => w + (i === f.hide ? 56 : Math.max(56, x.length * 8 + (spriteFor(x) ? 0 : 26))), (f.items.length - 1) * 26) > 318;
  return (
    <div className={cx('mx-auto flex max-w-[600px] items-center justify-center', tall ? 'flex-col gap-1.5 sm:flex-row sm:gap-2' : 'gap-[3px] sm:gap-6')}>
      {f.items.map((x, i) => (
        <div key={i} className={cx('flex min-w-0 items-center', tall ? 'flex-col gap-1.5 sm:flex-row sm:gap-2' : 'gap-[3px] sm:gap-6')}>
          <div className="min-w-0"><Node text={x} hidden={i === f.hide} /></div>
          {i < f.items.length - 1 && (tall
            ? <><ArrowDown className="size-5 shrink-0 text-ink-400 sm:hidden" strokeWidth={2.4} /><ArrowRight className="hidden size-5 shrink-0 text-ink-400 sm:block" strokeWidth={2.4} /></>
            : <ArrowRight className="size-5 shrink-0 text-ink-400" strokeWidth={2.4} />)}
        </div>
      ))}
    </div>
  );
}

function Cycle({ f }: { f: Of<'chain'> }) {
  const k = f.items.length;
  const pos = (i: number, r = 1) => { const a = (i / k) * 2 * Math.PI - Math.PI / 2; return [50 + 34 * r * Math.cos(a), 50 + 36 * r * Math.sin(a)] as const; };
  return (
    <div className="relative mx-auto aspect-[1/1] w-full max-w-[380px]">
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full">
        {f.items.map((_, i) => {
          // Seta curva no meio do caminho entre um item e o próximo.
          const gap = k <= 3 ? 0.3 : k === 4 ? 0.32 : 0.36;
          const [x1, y1] = pos(i + gap);
          const [x2, y2] = pos(i + 1 - gap);
          const [xb, yb] = pos(i + 1 - gap - 0.08);
          const a = Math.atan2(y2 - yb, x2 - xb);
          const head = (d: number) => `${(x2 - 3.4 * Math.cos(a + d)).toFixed(2)} ${(y2 - 3.4 * Math.sin(a + d)).toFixed(2)}`;
          return <path key={i} d={`M${x1} ${y1}A34 36 0 0 1 ${x2} ${y2}M${head(0.6)}L${x2} ${y2}L${head(-0.6)}`} fill="none" stroke={SOFT} strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round" />;
        })}
      </svg>
      {f.items.map((x, i) => {
        const [l, tp] = pos(i);
        return <div key={i} className="absolute w-[30%] -translate-x-1/2 -translate-y-1/2" style={{ left: `${l}%`, top: `${tp}%` }}><Node text={x} hidden={i === f.hide} /></div>;
      })}
    </div>
  );
}

function Timeline({ f }: { f: Of<'timeline'> }) {
  return (
    <ol className="mx-auto max-w-[440px]">
      {f.events.map((e, i) => {
        const hidden = i === f.hide;
        const mark = <span className="inline-grid h-8 min-w-14 place-items-center rounded-lg border-2 border-dashed px-3 text-[18px] font-bold leading-none" style={{ borderColor: ASK, color: ASK }}>?</span>;
        return (
          <li key={i} className="relative flex min-h-[46px] items-center gap-4 py-1.5">
            <span className="w-16 shrink-0 text-right font-titulo text-[19px] font-bold tabular-nums text-ink-100">{hidden && f.hideYear ? mark : e.year}</span>
            <span className="relative w-3.5 shrink-0 self-stretch">
              {i > 0 && <span className="absolute left-1/2 top-[-6px] h-[calc(50%+6px)] w-[2px] -translate-x-1/2 bg-ink-600" />}
              {i < f.events.length - 1 && <span className="absolute bottom-[-6px] left-1/2 h-[calc(50%+6px)] w-[2px] -translate-x-1/2 bg-ink-600" />}
              <span className="absolute left-1/2 top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: hidden ? ASK : BLUE }} />
            </span>
            <span className="min-w-0 flex-1 text-[15px] font-medium leading-snug text-ink-200">{hidden && !f.hideYear ? mark : e.text}</span>
          </li>
        );
      })}
    </ol>
  );
}
