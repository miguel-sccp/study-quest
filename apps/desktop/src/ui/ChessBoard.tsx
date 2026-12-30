import { useEffect, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Crown, RotateCcw, Undo2, X } from 'lucide-react';
import { bestMoveAsync, gameStatus, type Level } from '../lib/chessEngine';
import { Button, cx } from './kit';
import { t, tk } from '../lib/i18n';

const GLYPH: Record<string, string> = { wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙', bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟' };
const NAMES: Record<string, string> = { k: tk('rei'), q: tk('dama'), r: tk('torre'), b: tk('bispo'), n: tk('cavalo'), p: tk('peão') };
const FILES = 'abcdefgh';

/** Tabuleirozinho: xadrez com as regras completas e um adversário no próprio app. */
export function ChessBoard({ onClose }: { onClose?: () => void }) {
  const [game] = useState(() => new Chess());
  const [fen, setFen] = useState(game.fen());
  const [mode, setMode] = useState<'app' | 'livre'>('app');
  const [level, setLevel] = useState<Level>(2);
  const [picked, setPicked] = useState<Square | null>(null);
  const [thinking, setThinking] = useState(false);
  const [last, setLast] = useState<{ from: string; to: string } | null>(null);
  const status = useMemo(() => gameStatus(game), [game, fen]);
  const board = useMemo(() => game.board(), [game, fen]);
  const targets = useMemo(() => (picked ? new Set(game.moves({ square: picked, verbose: true }).map((m) => m.to)) : new Set<string>()), [game, picked, fen]);
  const history = useMemo(() => game.history(), [game, fen]);

  // Vez do app: joga de pretas. O lance é calculado em segundo plano, sem travar a tela.
  useEffect(() => {
    if (mode !== 'app' || game.turn() !== 'b' || game.isGameOver()) return;
    let cancelled = false;
    setThinking(true);
    const fenNow = game.fen();
    const timer = setTimeout(() => {
      void bestMoveAsync(fenNow, level).then((m) => {
        if (cancelled || game.fen() !== fenNow) return;
        if (m) { game.move(m); setLast({ from: m.from, to: m.to }); }
        setFen(game.fen());
        setThinking(false);
      });
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); setThinking(false); };
  }, [fen, mode, level, game]);

  function click(sq: Square) {
    if (thinking || status.over) return;
    if (mode === 'app' && game.turn() !== 'w') return;
    const piece = game.get(sq);
    if (picked && targets.has(sq)) {
      const m = game.move({ from: picked, to: sq, promotion: 'q' });
      setLast({ from: m.from, to: m.to });
      setPicked(null);
      setFen(game.fen());
      return;
    }
    setPicked(piece && piece.color === game.turn() ? (picked === sq ? null : sq) : null);
  }

  function undo() {
    game.undo();
    if (mode === 'app' && game.turn() === 'b') game.undo();
    setPicked(null);
    setLast(null);
    setFen(game.fen());
  }
  function reset() {
    game.reset();
    setPicked(null);
    setLast(null);
    setFen(game.fen());
  }

  return (
    <section aria-label={t('Tabuleirozinho')} className="mt-12 overflow-hidden rounded-2xl border border-ink-700 bg-ink-850">
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-700 px-4 py-3">
        <Crown className="size-4 text-brand-400" />
        <span className="inline-block text-[14px] font-semibold first-letter:uppercase">{t('tabuleirozinho')}</span>
        <select aria-label={t('Modo')} value={mode} onChange={(e) => { setMode(e.target.value as 'app' | 'livre'); setPicked(null); }}
          className="ml-1 rounded-lg border border-ink-700 bg-ink-900 px-2 py-1 text-[13px] text-ink-100">
          <option value="app">{t('Jogar contra o app')}</option>
          <option value="livre">{t('Livre (mexer os dois lados)')}</option>
        </select>
        {mode === 'app' && (
          <select aria-label={t('Nível')} value={level} onChange={(e) => setLevel(Number(e.target.value) as Level)}
            className="rounded-lg border border-ink-700 bg-ink-900 px-2 py-1 text-[13px] text-ink-100">
            <option value={1}>{t('Fácil')}</option>
            <option value={2}>{t('Médio')}</option>
            <option value={3}>{t('Difícil')}</option>
          </select>
        )}
        <span className="flex-1" />
        {onClose && <button aria-label={t('Fechar tabuleirozinho')} onClick={onClose} className="rounded-full p-1 text-ink-400 hover:bg-ink-800 hover:text-ink-100"><X className="size-4" /></button>}
      </div>

      <div className="flex flex-col items-center gap-4 p-4 sm:flex-row sm:items-start">
        <div className="grid aspect-square w-full max-w-[400px] grid-cols-8 overflow-hidden rounded-lg border border-ink-700 select-none" role="grid" aria-label={t('Tabuleiro de xadrez')}>
          {board.map((row, r) => row.map((cell, f) => {
            const sq = `${FILES[f]}${8 - r}` as Square;
            const dark = (r + f) % 2 === 1;
            const isTarget = targets.has(sq);
            const isLast = last && (last.from === sq || last.to === sq);
            return (
              <button key={sq} type="button" onClick={() => click(sq)}
                aria-label={sq + (cell ? ', ' + (cell.color === 'w' ? t('{peca} branco', { peca: t(NAMES[cell.type]!) }) : t('{peca} preto', { peca: t(NAMES[cell.type]!) })) : '') + (isTarget ? ', ' + t('lance possível') : '')}
                className={cx('relative grid place-items-center text-[min(9vw,40px)] leading-none',
                  dark ? 'bg-[#b58863]' : 'bg-[#f0d9b5]',
                  isLast && 'after:absolute after:inset-0 after:bg-yellow-300/35',
                  picked === sq && 'ring-4 ring-inset ring-brand-500')}>
                {cell && <span className={cx('relative z-[1]', cell.color === 'w' ? 'text-white [text-shadow:0_0_2px_#000,0_0_1px_#000]' : 'text-black')}>{GLYPH[cell.color + cell.type]}</span>}
                {isTarget && <span className={cx('absolute z-[2] rounded-full bg-black/25', cell ? 'inset-1 border-4 border-black/25 bg-transparent' : 'size-1/4')} />}
                {f === 0 && <span className={cx('absolute left-0.5 top-0.5 text-[10px] font-semibold', dark ? 'text-[#f0d9b5]' : 'text-[#b58863]')}>{8 - r}</span>}
                {r === 7 && <span className={cx('absolute bottom-0.5 right-1 text-[10px] font-semibold', dark ? 'text-[#f0d9b5]' : 'text-[#b58863]')}>{FILES[f]}</span>}
              </button>
            );
          }))}
        </div>

        <div className="w-full min-w-0 flex-1 space-y-3">
          <div className={cx('rounded-xl px-4 py-3 text-[15px] font-medium', status.over ? 'bg-brand-500/12 text-brand-400' : 'bg-ink-900 text-ink-100')} aria-live="polite">
            {thinking ? t('O app está pensando…') : status.text}
          </div>
          <p className="text-[13px] text-ink-400">
            {mode === 'app' ? t('Você joga de brancas. Toque numa peça e depois na casa de destino. O peão que chega ao fim vira dama.') : t('Mova as peças dos dois lados para estudar uma abertura ou uma posição da lição.')}
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={undo} disabled={!history.length || thinking}><Undo2 className="size-4" /> {t('Voltar lance')}</Button>
            <Button size="sm" variant="ghost" onClick={reset} disabled={thinking}><RotateCcw className="size-4" /> {t('Novo jogo')}</Button>
          </div>
          {history.length > 0 && (
            <ol className="max-h-40 overflow-auto rounded-xl bg-ink-900 px-4 py-2 font-mono text-[13px] text-ink-300">
              {Array.from({ length: Math.ceil(history.length / 2) }, (_, i) => (
                <li key={i}>{i + 1}. {history[i * 2]} {history[i * 2 + 1] ?? ''}</li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
}
