import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Lock, Swords } from 'lucide-react';
import { BOSS_PASS_SCORE, BOSS_READY_SCORE, PASS_SCORE, masteryLabel, unitMastery, type Lesson, type TrackView } from '@sq/core';
import type { CatBreed } from '../lib/catBreeds';
import { randomCatPhrase } from '../lib/catPhrases';
import { t, tk } from '../lib/i18n';
import { END, heldByAverage, lastSpot, layoutPath, pathEdges, saveSpot, unitDone, waitingLesson, type PathEdge, type PathNode } from '../lib/trackPath';
import { Cat, CatBox, WalkingCat } from './Cat';
import { Button, cx } from './kit';
import { MathText } from './MathText';
import { Bubble } from './questions';
import { reducedMotion, toDrawing, useCatPokes } from './useCatPokes';

const KIND_LABEL: Record<Lesson['kind'], string> = { lesson: tk('Lição'), practice: tk('Prática'), review: tk('Revisão'), boss: tk('Desafio da unidade') };
const pct = (v: number) => Math.round(v * 100);
/** Tempo para a bolinha ser pintada antes de o Otto sair andando. */
const PAINT_MS = 650;

/**
 * A trilha como um caminho (desenho escolhido pelo Miguel em 30/12, "Pegadas"): cada etapa é uma bolinha do
 * cartão-resposta e o Otto espera em cima da próxima. Na volta de uma lição ele anda até a etapa nova e deixa
 * patinhas no lugar dos pontinhos. As contas do caminho estão em lib/trackPath.ts.
 */
export function TrackPath({ view, streak, breed }: { view: TrackView; streak: number; breed?: CatBreed }) {
  const { units, statuses, progress, concepts, tree } = view;
  const trackId = tree.track.id;
  const target = waitingLesson(units, statuses, progress);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  // Onde o Otto está agora: começa onde ele parou da última vez neste aparelho.
  const [spot, setSpot] = useState(() => lastSpot(trackId) ?? target);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Unidade pronta fica dobrada numa linha só, menos enquanto o Otto ainda está saindo dela.
  const isOpen = useCallback((i: number) => {
    const u = units[i]!;
    return !unitDone(u, statuses) || opened.has(u.unit.id) || (spot !== target && u.lessons.some((l) => l.id === spot));
  }, [units, statuses, opened, spot, target]);

  // Em texto, para o caminho só ser refeito quando muda de verdade: a trilha é relida no meio da caminhada.
  const shape = JSON.stringify(units.map((u, i) => (isOpen(i) ? u.lessons.map((x) => ({ id: x.id, boss: x.kind === 'boss' })) : null)));
  const firstId = units[0]?.lessons[0]?.id;
  const { layout, edges } = useMemo(() => {
    const l = layoutPath(JSON.parse(shape) as ({ id: string; boss: boolean }[] | null)[], width, target);
    return { layout: l, edges: pathEdges(l, l.nodes[0]?.id !== firstId) };
  }, [shape, firstId, width, target]);
  const node = useMemo(() => new Map(layout.nodes.map((n) => [n.id, n])), [layout]);
  const order = useMemo(() => new Map(layout.nodes.map((n, i) => [n.id, i])), [layout]);
  const here = order.get(spot) ?? order.get(target) ?? 0;
  const arrive = useCallback((id: string) => { setSpot(id); saveSpot(trackId, id); }, [trackId]);

  if (!target) return null;
  return (
    <div ref={box} className="sq-trilha" data-larga={layout.wide} style={{ height: width ? layout.height : undefined }}>
      {width > 0 && (
        <>
          <svg className="sq-pegadas" aria-hidden="true">
            <defs>
              <g id="sq-pata"><ellipse cy="2.5" rx="4.6" ry="3.8" /><circle cx="-5" cy="-2.5" r="1.9" /><circle cx="-1.9" cy="-5" r="2" /><circle cx="1.9" cy="-5" r="2" /><circle cx="5" cy="-2.5" r="1.9" /></g>
            </defs>
            {edges.map((e) => {
              const on = e.from === null || statuses.get(e.to) === 'completed' || (order.get(e.to) ?? 0) <= here;
              return <Footprints key={`${e.from}>${e.to}`} edge={e} on={on} />;
            })}
          </svg>

          {layout.bands.map((band) => {
            const uv = units[band.unit]!;
            const done = uv.lessons.filter((l) => statuses.get(l.id) === 'completed').length;
            const all = unitDone(uv, statuses);
            const open = isOpen(band.unit);
            const hasConcepts = uv.lessons.some((l) => l.conceptIds.length);
            const unlocked = uv.lessons.some((l) => statuses.get(l.id) !== 'locked');
            return (
              <section key={uv.unit.id} className="sq-faixa" style={{ top: band.y, height: band.h }} aria-label={uv.unit.title}>
                {all && <span className="sq-etapa shrink-0" data-feita="true"><Bubble /></span>}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] text-ink-400">
                    {t('Unidade {n}', { n: band.unit + 1 })} · {all ? t('feita') : t('{done} de {total}', { done, total: uv.lessons.length })}
                    {hasConcepts && done > 0 && <> · {t('domínio {nivel}', { nivel: t(masteryLabel(unitMastery(uv, concepts))).toLowerCase() })}</>}
                  </div>
                  <h2 className={cx('truncate text-[22px] font-extrabold leading-tight tracking-[-0.015em] sm:text-[26px]', !unlocked && 'text-ink-400')}><MathText>{uv.unit.title}</MathText></h2>
                </div>
                {done > 0 && open && (
                  <Link className="sq-faixa-acao" to={`/praticar/unidade?unit=${uv.unit.id}&track=${trackId}&kind=practice`} aria-label={t('Praticar unidade')}>{t('Praticar')}</Link>
                )}
                {all && (
                  <button type="button" className="sq-faixa-acao" aria-expanded={open} aria-label={open ? t('Fechar {nome}', { nome: uv.unit.title }) : t('Abrir {nome}', { nome: uv.unit.title })}
                    onClick={() => setOpened((s) => { const n = new Set(s); if (!n.delete(uv.unit.id)) n.add(uv.unit.id); return n; })}>
                    {open ? t('Fechar') : t('Abrir')}
                  </button>
                )}
              </section>
            );
          })}

          <ol>
            {units.flatMap((uv) => uv.lessons.map((l, i) => {
              const n = node.get(l.id);
              return n && <Step key={l.id} n={n} width={width} wide={layout.wide} lesson={l} index={i + 1} status={statuses.get(l.id) ?? 'locked'} best={progress.get(l.id)?.bestScore ?? 0}
                current={l.id === target} waiting={spot !== target} held={l.id === target && heldByAverage(uv, statuses)} painting={l.id === spot && spot !== target} />;
            }))}
          </ol>

          <Finish n={node.get(END)!} width={width} wide={layout.wide} done={target === END} />
          <Walker key={trackId} nodes={node} order={layout.nodes} edges={edges} spot={spot} target={target} width={width} wide={layout.wide} root={box}
            streak={streak} breed={breed} onArrive={arrive} phrase={phraseFor(target, units, view)} />
        </>
      )}
    </div>
  );
}

/** O que o Otto diz parado: só falas já aprovadas (lib/catPhrases.ts). */
function phraseFor(target: string, units: TrackView['units'], view: TrackView): string | undefined {
  if (target === END) return t('Você terminou! Eu nunca duvidei. Quase nunca.');
  const l = units.flatMap((u) => u.lessons).find((x) => x.id === target);
  if (view.statuses.get(target) === 'available' && (view.progress.get(target)?.bestScore ?? 0) > 0) return t('Eu não julgo seus erros. Eu coleciono.');
  return l?.kind === 'boss' ? t('Respira. A questão não morde. Eu talvez.') : undefined;
}

/** Fala sorteada para o meio da trilha: a de quem terminou fica para o fim. */
function midwayPhrase() {
  const end = t('Você terminou! Eu nunca duvidei. Quase nunca.');
  let p = randomCatPhrase();
  while (p === end) p = randomCatPhrase(end);
  return p;
}

/** Um trecho do caminho: pontinhos no que falta, patinhas no que já foi. */
function Footprints({ edge, on }: { edge: PathEdge; on: boolean }) {
  return (
    <g>
      {edge.marks.map((m, i) => {
        const side = i % 2 ? 5 : -5;
        const a = (m.deg * Math.PI) / 180;
        return (
          <g key={i} data-trecho={edge.to} data-s={m.s} data-pisada={on}>
            <circle cx={m.x} cy={m.y} r="3" />
            <use href="#sq-pata" transform={`translate(${(m.x - Math.sin(a) * side).toFixed(1)} ${(m.y + Math.cos(a) * side).toFixed(1)}) rotate(${(m.deg + 90).toFixed(0)}) scale(1.15)`} />
          </g>
        );
      })}
    </g>
  );
}

function Step({ n, width, wide, lesson, index, status, best, current, waiting, held, painting }: {
  n: PathNode; width: number; wide: boolean; lesson: Lesson; index: number; status: 'locked' | 'available' | 'completed'; best: number;
  current: boolean; waiting: boolean; held: boolean; painting: boolean;
}) {
  const nav = useNavigate();
  const [why, setWhy] = useState(0);
  const boss = lesson.kind === 'boss';
  const tried = status === 'available' && best > 0;
  const details = [
    lesson.title !== KIND_LABEL[lesson.kind] && t(KIND_LABEL[lesson.kind]), t('{n} min', { n: lesson.estMinutes }),
    status === 'completed' && best > 0 && t('melhor resultado {pct}%', { pct: pct(best) }),
    held && t('refaça pra abrir o desafio'),
    tried && t('você tirou {pct}%, precisa de {min}%', { pct: pct(best), min: pct(boss ? BOSS_PASS_SCORE : PASS_SCORE) }),
    boss && status === 'locked' && t('abre com as lições feitas e média de {pct}%', { pct: pct(BOSS_READY_SCORE) }),
    lesson.status === 'needs_content' && !boss && !tried && status !== 'completed' && (lesson.origin === 'ai' ? t('fica pronta quando você abrir') : t('texto do material')),
  ].filter(Boolean).join(' · ');
  const marker = (
    <span className="sq-etapa shrink-0" data-feita={status === 'completed'}>
      <Bubble>{status === 'completed' ? null : boss ? (status === 'locked' ? <Lock className="size-5" /> : <Swords className="size-6" />) : index}</Bubble>
    </span>
  );
  const text = (
    <span className="sq-passo-texto">
      <span className={cx('font-titulo text-[18px] font-bold leading-[1.15]', wide ? 'line-clamp-2' : 'line-clamp-3')}><MathText>{lesson.title}</MathText></span>
      <span className="mt-1 block text-[14px] leading-[1.35] text-ink-400" role={why ? 'status' : undefined}>
        {why && !boss ? t('Conclua a etapa anterior com pelo menos {pct}% de acertos para desbloquear esta.', { pct: pct(PASS_SCORE) }) : details}
      </span>
    </span>
  );
  const w = wide ? 224 : width - 78;
  const style = { top: n.y - n.r, width: w, left: wide ? n.x - w / 2 : n.side ? width - (52 - n.r) - w : 52 - n.r };
  return (
    <li className="sq-passo" data-situacao={status} data-desafio={boss || undefined} data-lado={wide ? 'meio' : n.side ? 'direita' : 'esquerda'} data-pintando={painting || undefined} style={style}>
      {status === 'locked' ? (
        <button key={why} type="button" className={cx('sq-passo-alvo', why > 0 && 'sq-treme')} aria-label={`${lesson.title}. ${t('Bloqueada')}. ${details}`}
          title={t('Conclua as etapas anteriores com bom desempenho para desbloquear')} onClick={() => setWhy((x) => x + 1)}>{marker}{text}</button>
      ) : (
        <Link to={`/licao/${lesson.id}`} className="sq-passo-alvo" aria-label={`${lesson.title}. ${status === 'completed' ? t('Feita') : ''} ${details}`}>{marker}{text}</Link>
      )}
      {current && (
        <Button size="lg" className="sq-passo-botao" style={waiting ? { visibility: 'hidden' } : undefined} onClick={() => nav(`/licao/${lesson.id}`)}>
          {status === 'completed' || tried ? t('Refazer') : boss ? t('Enfrentar') : t('Começar')}
        </Button>
      )}
    </li>
  );
}

/** O fim da trilha: a caixa de papelão que o Otto quer. */
function Finish({ n, width, wide, done }: { n: PathNode; width: number; wide: boolean; done: boolean }) {
  return (
    <>
      <svg viewBox="0 0 120 120" width="112" height="112" className="pointer-events-none absolute z-[1]" style={{ left: n.x - 56, top: n.y - 104 }} aria-hidden="true"><CatBox /></svg>
      <div className={cx('absolute', wide ? 'text-center' : n.side === 1 && 'text-right')} style={wide ? { left: n.x - 150, width: 300, top: n.y + 12 } : { top: n.y - 40, width: width - 170, left: n.side ? 16 : 154 }}>
        <div className="font-titulo text-[18px] font-bold leading-tight">{done ? t('Trilha completa') : t('Fim da trilha')}</div>
        <div className="mt-0.5 text-[14px] text-ink-400">{done ? t('O Otto ficou com a caixa.') : t('O Otto quer essa caixa.')}</div>
      </div>
    </>
  );
}

const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2);

/** O Otto no caminho: sentado em cima da etapa da vez, ou andando até ela. O passo a passo mexe direto no elemento, sem redesenhar a tela. */
function Walker({ nodes, order, edges, spot, target, width, wide, root, streak, breed, phrase, onArrive }: {
  nodes: Map<string, PathNode>; order: PathNode[]; edges: PathEdge[]; spot: string; target: string; width: number; wide: boolean;
  root: React.RefObject<HTMLDivElement | null>; streak: number; breed?: CatBreed; phrase?: string; onArrive: (id: string) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const flip = useRef<HTMLSpanElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const [walking, setWalking] = useState(false);
  const [away, setAway] = useState(false);
  const poke = useCatPokes();
  const size = wide ? 112 : 104;
  const at = nodes.get(spot) ?? nodes.get(target)!;

  const reveal = useCallback((smooth: boolean, always = false) => {
    const r = btn.current?.getBoundingClientRect();
    if (r && (always || r.top < 70 || r.bottom > innerHeight - 170)) btn.current!.scrollIntoView({ block: 'center', behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' });
  }, []);

  // Parado: em cima da bolinha (ou dentro da caixa, no fim).
  useLayoutEffect(() => {
    if (walking || !el.current) return;
    el.current.style.transform = `translate(${at.x}px, ${at.id === END ? at.y + 9 : at.y - at.r + 3}px)`;
  }, [at, walking]);
  useLayoutEffect(() => { reveal(false); }, [reveal]);

  useEffect(() => {
    if (spot === target) return;
    const from = order.findIndex((n) => n.id === spot), to = order.findIndex((n) => n.id === target);
    // Sem animação, sem ponto de partida ou longe demais (progresso de outro aparelho): ele já aparece lá.
    if (reducedMotion() || from < 0 || to < 0 || Math.abs(to - from) > 3) { onArrive(target); return; }
    let frame = 0;
    const timer = setTimeout(() => {
      setWalking(true);
      const step = Math.sign(to - from);
      const quick = Math.abs(to - from) > 1 ? 0.6 : 1;
      let i = from, dir = 0;
      const next = () => {
        if (i === to) { setWalking(false); onArrive(target); return; }
        const a = order[i]!, b = order[i + step]!;
        const last = step > 0 ? b : a;
        const e = edges.find((x) => x.to === last.id && x.from === (step > 0 ? a : b).id);
        if (!e) { setWalking(false); onArrive(target); return; }
        const marks = step > 0 ? [...(root.current?.querySelectorAll<SVGGElement>('[data-trecho]') ?? [])].filter((m) => m.dataset.trecho === e.to) : [];
        const ms = Math.max(850, Math.min(1900, e.length * 4.6)) * quick;
        const t0 = performance.now();
        const tick = (now: number) => {
          const k = Math.max(0, Math.min(1, (now - t0) / ms));
          const s = ease(k) * e.length;
          const p = e.at(step > 0 ? s : e.length - s);
          const dx = Math.cos((p.deg * Math.PI) / 180) * step;
          if (Math.abs(dx) > 0.15) dir = Math.sign(dx);
          else if (!dir) dir = b.x >= a.x ? 1 : -1;
          // Desce da bolinha no começo e sobe na próxima no fim.
          const up = s < 34 ? a.r * (1 - s / 34) : e.length - s < 34 ? b.r * (1 - (e.length - s) / 34) : 0;
          if (el.current) el.current.style.transform = `translate(${p.x.toFixed(1)}px, ${(p.y - up + 4).toFixed(1)}px)`;
          if (flip.current) flip.current.style.transform = dir < 0 ? 'scaleX(-1)' : '';
          for (const m of marks) if (Number(m.dataset.s) < s - 6) m.dataset.pisada = 'true';
          if (k < 1) { frame = requestAnimationFrame(tick); return; }
          i += step;
          next();
        };
        frame = requestAnimationFrame(tick);
      };
      next();
    }, PAINT_MS);
    return () => { clearTimeout(timer); cancelAnimationFrame(frame); setWalking(false); };
  }, [spot, target, order, edges, onArrive, root]);

  // Chegou: se a etapa nova ficou fora da tela, a tela acompanha.
  const arrived = useRef(spot);
  useEffect(() => {
    if (arrived.current === spot) return;
    arrived.current = spot;
    reveal(true);
  }, [spot, reveal]);

  useEffect(() => {
    const io = new IntersectionObserver((es) => setAway(!es.at(-1)!.isIntersecting));
    if (btn.current) io.observe(btn.current);
    return () => io.disconnect();
  }, []);

  const move = poke.move;
  // Uma fala por parada.
  const general = useMemo(() => phrase ?? midwayPhrase(), [phrase, spot]);
  const said = walking || spot !== target ? null : poke.line?.text ?? (poke.awake ? null : general);
  const left = wide ? at.x > width * 0.6 : at.side === 1;
  const room = wide ? 210 : width - (left ? width - at.x : at.x) - size / 2 - 30;
  const tapTo = move?.name === 'tapa' ? toDrawing(btn.current?.querySelector('svg') ?? null, move.at) ?? { x: 74, y: 44 } : undefined;
  return (
    <>
      <div ref={el} className="sq-otto" data-anda={walking} data-caixa={spot === END && !walking}>
        <button ref={btn} type="button" onClick={poke.onClick} disabled={walking} aria-label={t('Tocar no gatinho')} title={t('Tocar no gatinho')}
          style={{ left: -size / 2, top: (-size * 111) / 120, width: size, height: size }}>
          {walking
            ? <span ref={flip} className="block" style={{ marginLeft: -size / 8, width: size * 1.25 }}><WalkingCat streak={streak} breed={breed} size={size} /></span>
            : <Cat key={move?.n ?? 0} streak={streak} size={size} poke={move?.name} tapTo={tapTo} breed={breed} />}
        </button>
        {said && <div key={said} role="status" className="sq-otto-fala" data-lado={left ? 'esquerda' : 'direita'}
          style={{ maxWidth: Math.min(230, room), bottom: size * (spot === END ? 0.72 : 0.4), [left ? 'right' : 'left']: size / 2 + 8 }}>{said}</div>}
      </div>
      {away && (
        <div className="sq-volta">
          <button type="button" onClick={() => reveal(true, true)}><Cat streak={streak} size={36} breed={breed} />{t('Voltar pro Otto')}</button>
        </div>
      )}
    </>
  );
}
