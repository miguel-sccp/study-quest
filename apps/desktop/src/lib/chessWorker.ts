/// <reference lib="webworker" />
import { bestMove, type Level } from './chessEngine';

// O adversário pensa fora da tela principal, para o app não travar no nível difícil.
self.onmessage = (e: MessageEvent<{ id: number; fen: string; level: Level }>) => {
  const { id, fen, level } = e.data;
  const m = bestMove(fen, level);
  (self as unknown as Worker).postMessage({ id, move: m ? { from: m.from, to: m.to, promotion: m.promotion } : null });
};
