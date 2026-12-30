import type { Lesson, LessonProgress, LessonProgressStatus, UnitView } from '@sq/core';

/**
 * O caminho da trilha (ui/TrackPath.tsx): onde fica cada etapa, por onde o Otto anda e onde ele espera.
 * Só contas, sem tela. No celular as etapas vão de um lado para o outro; numa tela larga, são três por linha,
 * uma linha para cada lado.
 */
export const END = 'fim';
const WIDE = 700;
const BAND = { small: 78, wide: 92 };

type Statuses = Map<string, LessonProgressStatus>;
type Progress = Map<string, LessonProgress>;

/**
 * A etapa em que o Otto espera: a primeira que dá para fazer. Se todas as lições da unidade foram feitas mas a média
 * não abriu o desafio, é a de nota mais baixa (refazer sobe a média). Com tudo feito, o fim da trilha.
 */
export function waitingLesson(units: UnitView[], statuses: Statuses, progress: Progress): string {
  const all = units.flatMap((u) => u.lessons);
  const open = all.find((l) => statuses.get(l.id) === 'available');
  if (open) return open.id;
  const unit = units.find((u) => u.lessons.some((l) => statuses.get(l.id) !== 'completed'));
  if (!unit) return all.length ? END : '';
  const score = (l: Lesson) => progress.get(l.id)?.bestScore ?? 0;
  const done = unit.lessons.filter((l) => l.kind !== 'boss' && statuses.get(l.id) === 'completed');
  return done.length ? done.reduce((a, l) => (score(l) < score(a) ? l : a)).id : unit.lessons[0]!.id;
}

/** As lições da unidade foram todas feitas e o desafio continua fechado: falta média (ou domínio). */
export const heldByAverage = (u: UnitView, statuses: Statuses) =>
  u.lessons.some((l) => l.kind === 'boss' && statuses.get(l.id) === 'locked')
  && u.lessons.every((l) => l.kind === 'boss' || statuses.get(l.id) === 'completed');

export const unitDone = (u: UnitView, statuses: Statuses) => u.lessons.length > 0 && u.lessons.every((l) => statuses.get(l.id) === 'completed');

export interface PathNode { id: string; x: number; y: number; r: number; /** 1 = lado direito, ou linha que vai da direita para a esquerda. */ side: 0 | 1 }
export interface PathBand { unit: number; y: number; h: number }
export interface PathLayout { wide: boolean; width: number; height: number; nodes: PathNode[]; bands: PathBand[] }

/** `units` traz as etapas de cada unidade; unidade fechada (dobrada) vem como null e ocupa só a faixa do nome. */
export function layoutPath(units: ({ id: string; boss: boolean }[] | null)[], width: number, current: string): PathLayout {
  const wide = width >= WIDE;
  const nodes: PathNode[] = [];
  const bands: PathBand[] = [];
  const h = wide ? BAND.wide : BAND.small;
  let y = 0;
  let row = 0;
  units.forEach((steps, unit) => {
    bands.push({ unit, y, h });
    y += h;
    if (!steps?.length) return;
    y += 140;
    const perRow = wide ? 3 : 1;
    for (let i = 0; i < steps.length; i += perRow) {
      const side = (row++ % 2) as 0 | 1;
      const line = steps.slice(i, i + perRow);
      line.forEach((s, k) => nodes.push({
        id: s.id, y, side, r: s.boss ? 30 : 27,
        x: wide ? 42 + ((side ? 2 - k : k) + 0.5) * column(width) : side ? width - 52 : 52,
      }));
      // A etapa da vez tem o botão embaixo e precisa de mais espaço.
      y += (wide ? 226 : 168) + (line.some((s) => s.id === current) ? (wide ? 40 : 72) : 0);
    }
    y -= wide ? 60 : 50;
  });
  y += 150;
  const side = (row % 2) as 0 | 1;
  nodes.push({ id: END, x: wide ? width / 2 : side ? width - 76 : 76, y, r: 0, side });
  return { wide, width, height: y + (wide ? 96 : 70), nodes, bands };
}

const column = (width: number) => (width - 84) / 3;

export interface PathPoint { x: number; y: number; /** Direção do passo, em graus (0 = para a direita). */ deg: number }
export interface PathEdge { from: string | null; to: string; length: number; at(s: number): PathPoint; marks: ({ s: number } & PathPoint)[] }

type P = readonly [number, number];
const cubic = (a: P, b: P, c: P, d: P): P[] => Array.from({ length: 48 }, (_, i) => {
  const t = (i + 1) / 48, u = 1 - t;
  const f = (k: 0 | 1) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k];
  return [f(0), f(1)];
});

function route(a: PathNode, b: PathNode, l: PathLayout): P[] {
  const p: P = [a.x, a.y], q: P = [b.x, b.y];
  if (!l.wide) { const k = (b.y - a.y) * 0.86; return [p, ...cubic(p, [a.x, a.y + k], [b.x, b.y - k], q)]; }
  if (a.y === b.y) return [p, q];
  const dir = a.side ? -1 : 1;
  if (b.id === END) return [p, ...cubic(p, [a.x + dir * 185, a.y], [a.x + dir * 125, b.y], q)];
  // Fim da linha: segue até a borda, faz a volta e entra na linha de baixo pelo mesmo lado.
  const col = column(l.width);
  const edge = (a.side ? 42 + col / 2 : l.width - 42 - col / 2) + dir * 60;
  return [p, [edge, a.y], ...cubic([edge, a.y], [edge + dir * col * 0.49, a.y], [edge + dir * col * 0.49, b.y], [edge, b.y]), q];
}

function edge(from: PathNode | null, to: PathNode, points: P[]): PathEdge {
  const dist = [0];
  for (let i = 1; i < points.length; i++) dist.push(dist[i - 1]! + Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]));
  const length = dist[dist.length - 1]!;
  const at = (s: number): PathPoint => {
    const v = Math.max(0, Math.min(length, s));
    let i = 1;
    while (i < dist.length - 1 && dist[i]! < v) i++;
    const a = points[i - 1]!, b = points[i]!;
    const k = (v - dist[i - 1]!) / (dist[i]! - dist[i - 1]! || 1);
    return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, deg: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI };
  };
  const marks: PathEdge['marks'] = [];
  const last = length - (to.r || 34) - 14;
  for (let s = from ? (from.r || 20) + 16 : 6; s <= last; s += 25) marks.push({ s, ...at(s) });
  return { from: from?.id ?? null, to: to.id, length, at, marks };
}

/** Os trechos entre as etapas que aparecem. O primeiro sai da faixa da unidade quando as anteriores estão fechadas. */
export function pathEdges(l: PathLayout, enters: boolean): PathEdge[] {
  const out: PathEdge[] = [];
  const first = l.nodes[0]!;
  const top = l.bands.filter((b) => b.y < first.y).at(-1);
  if (enters && top && first.id !== END) out.push(edge(null, first, [[first.x, top.y + top.h], [first.x, first.y]]));
  for (let i = 1; i < l.nodes.length; i++) out.push(edge(l.nodes[i - 1]!, l.nodes[i]!, route(l.nodes[i - 1]!, l.nodes[i]!, l)));
  return out;
}

/** Onde o Otto estava da última vez, por trilha, só neste aparelho: é de onde ele sai andando na volta da lição. */
const KEY = 'sq-otto-trilha:';
export function lastSpot(trackId: string): string | null {
  try { return localStorage.getItem(KEY + trackId); } catch { return null; }
}
export function saveSpot(trackId: string, id: string) {
  try { localStorage.setItem(KEY + trackId, id); } catch { /* sem armazenamento, ele só não anda */ }
}
