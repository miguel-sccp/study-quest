import { Chess, type Move, type PieceSymbol, type Color } from 'chess.js';
import { t } from './i18n';

/**
 * Adversário do tabuleirozinho, todo no próprio app (sem IA e sem internet).
 * Busca alfa-beta com valor das peças e tabelas de posição simples. Níveis: 1 (fácil) a 3 (difícil).
 */

const VALUE: Record<PieceSymbol, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

// Tabelas de posição (do ponto de vista das brancas, a8 primeiro).
const PST: Record<PieceSymbol, number[]> = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
};

/** Nota da posição para as brancas (positivo = brancas melhor), em centésimos de peão. */
export function evaluate(game: Chess): number {
  if (game.isCheckmate()) return game.turn() === 'w' ? -100000 : 100000;
  if (game.isDraw() || game.isStalemate()) return 0;
  let score = 0;
  const board = game.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = board[r]![f];
      if (!sq) continue;
      const idx = sq.color === 'w' ? r * 8 + f : (7 - r) * 8 + f;
      const v = VALUE[sq.type] + PST[sq.type][idx]!;
      score += sq.color === 'w' ? v : -v;
    }
  }
  return score;
}

function ordered(game: Chess): Move[] {
  // Capturas e promoções primeiro: a busca corta mais cedo.
  return game.moves({ verbose: true }).sort((a, b) => score(b) - score(a));
  function score(m: Move) {
    return (m.captured ? 10 * VALUE[m.captured] - VALUE[m.piece] : 0) + (m.promotion ? 800 : 0) + (m.san.includes('+') ? 50 : 0);
  }
}

function search(game: Chess, depth: number, alpha: number, beta: number, color: Color): number {
  if (depth === 0 || game.isGameOver()) {
    const e = evaluate(game);
    return color === 'w' ? e : -e;
  }
  let best = -Infinity;
  for (const m of ordered(game)) {
    game.move(m);
    const v = -search(game, depth - 1, -beta, -alpha, color === 'w' ? 'b' : 'w');
    game.undo();
    if (v > best) best = v;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

export type Level = 1 | 2 | 3;

/** Melhor lance para quem joga agora, ou null se o jogo acabou. Nível 1 erra de propósito às vezes. */
export function bestMove(fen: string, level: Level = 2, random = Math.random): Move | null {
  const game = new Chess(fen);
  const moves = ordered(game);
  if (!moves.length) return null;
  if (level === 1 && random() < 0.3) return moves[Math.floor(random() * moves.length)]!;
  const depth = level === 1 ? 1 : level === 2 ? 2 : 3;
  const color = game.turn();
  let best: Move[] = [];
  let bestScore = -Infinity;
  for (const m of moves) {
    game.move(m);
    const v = -search(game, depth - 1, -Infinity, Infinity, color === 'w' ? 'b' : 'w');
    game.undo();
    if (v > bestScore + 5) { bestScore = v; best = [m]; }
    else if (Math.abs(v - bestScore) <= 5) best.push(m);
  }
  return best[Math.floor(random() * best.length)] ?? moves[0]!;
}

/** Situação do jogo em português. */
export function gameStatus(game: Chess): { text: string; over: boolean } {
  const white = game.turn() === 'w';
  if (game.isCheckmate()) return { text: white ? t('Xeque-mate! Vitória das pretas.') : t('Xeque-mate! Vitória das brancas.'), over: true };
  if (game.isStalemate()) return { text: t('Empate por afogamento: o rei não está em xeque, mas não há lance possível.'), over: true };
  if (game.isThreefoldRepetition()) return { text: t('Empate por repetição de posição.'), over: true };
  if (game.isInsufficientMaterial()) return { text: t('Empate: não sobrou peça suficiente para dar xeque-mate.'), over: true };
  if (game.isDraw()) return { text: t('Empate pela regra dos 50 lances.'), over: true };
  if (game.inCheck()) return { text: white ? t('Xeque! Vez das brancas.') : t('Xeque! Vez das pretas.'), over: false };
  return { text: white ? t('Vez das brancas.') : t('Vez das pretas.'), over: false };
}

/** Pede o lance ao trabalhador em segundo plano; sem Worker (testes), calcula aqui mesmo. */
let worker: Worker | null = null;
let seq = 0;
export function bestMoveAsync(fen: string, level: Level): Promise<{ from: string; to: string; promotion?: string } | null> {
  if (typeof Worker === 'undefined') {
    const m = bestMove(fen, level);
    return Promise.resolve(m ? { from: m.from, to: m.to, promotion: m.promotion } : null);
  }
  try {
    worker ??= new Worker(new URL('./chessWorker.ts', import.meta.url), { type: 'module' });
  } catch {
    const m = bestMove(fen, level);
    return Promise.resolve(m ? { from: m.from, to: m.to, promotion: m.promotion } : null);
  }
  const id = ++seq;
  const w = worker;
  return new Promise((resolve) => {
    const h = (e: MessageEvent<{ id: number; move: { from: string; to: string; promotion?: string } | null }>) => {
      if (e.data.id !== id) return;
      w.removeEventListener('message', h);
      resolve(e.data.move);
    };
    w.addEventListener('message', h);
    w.postMessage({ id, fen, level });
  });
}
