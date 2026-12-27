import { useMemo, useState } from 'react';
import { Calculator as CalcIcon, Crown, Languages, Lock, SquareTerminal, Wrench, X } from 'lucide-react';
import { detectLessonTools, TOOL_NAMES, type ToolId } from '../lib/tools';
import { t } from '../lib/i18n';
import { cx } from './kit';
import { Calculator } from './Calculator';
import { CodeTerminal } from './CodeTerminal';
import { ChessBoard } from './ChessBoard';
import { Translator } from './Translator';

export const TOOL_ICON: Record<ToolId, typeof SquareTerminal> = { terminal: SquareTerminal, tabuleiro: Crown, tradutor: Languages, calculadora: CalcIcon };
const ALL: ToolId[] = ['calculadora', 'terminal', 'tradutor', 'tabuleiro'];

/**
 * Ferramentas durante o exercício: botão "Ferramentas" (no topo da tela do exercício) que abre um painel
 * por cima, sem sair da questão. No celular o painel sobe de baixo; no computador fica no canto.
 * O painel continua montado quando fechado, então a conta da calculadora ou o código do terminal não se perdem.
 * As ferramentas que combinam com a matéria aparecem primeiro, mas todas ficam disponíveis.
 * `blocked`: o professor desligou as ferramentas nesta prova.
 */
export function ToolsDock({ titles = [], bodies = [], lessonTitle = '', blocked = false }: { titles?: string[]; bodies?: string[]; lessonTitle?: string; blocked?: boolean }) {
  const detected = useMemo(() => detectLessonTools(titles, bodies), [titles.join('\n'), bodies.join('\n')]); // eslint-disable-line react-hooks/exhaustive-deps
  const order = useMemo(() => [...detected.list, ...ALL.filter((x) => !detected.list.includes(x))], [detected]);
  const [open, setOpen] = useState(false);
  const [tool, setTool] = useState<ToolId>(order[0]!);
  const [used, setUsed] = useState<Set<ToolId>>(() => new Set());
  const pick = (id: ToolId) => {
    setTool(id);
    setUsed((s) => new Set(s).add(id));
  };

  if (blocked)
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] text-ink-400" title={t('O professor desligou as ferramentas nesta prova.')}>
        <Lock className="size-4" /> <span className="hidden sm:inline">{t('Ferramentas bloqueadas')}</span>
      </span>
    );

  return (
    <>
      <button type="button" onClick={() => { setOpen((x) => !x); pick(tool); }} aria-expanded={open} aria-label={t('Ferramentas')}
        className={cx('inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium hover:bg-ink-800', open ? 'text-brand-500' : 'text-ink-300 hover:text-ink-100')}>
        <Wrench className="size-4" /> <span className="hidden sm:inline">{t('Ferramentas')}</span>
      </button>
      <div role="dialog" aria-label={t('Ferramentas')} hidden={!open}
        className="fixed inset-x-0 bottom-0 z-50 max-h-[78dvh] overflow-y-auto overscroll-contain rounded-t-3xl border border-ink-700 bg-ink-900 px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3 shadow-[0_-20px_60px_-15px_rgba(0,0,0,0.35)] sm:inset-x-auto sm:bottom-6 sm:right-6 sm:max-h-[85dvh] sm:w-[30rem] sm:rounded-2xl sm:pb-4">
        <div className="mb-3 flex items-center gap-2">
          <div role="tablist" aria-label={t('Ferramentas')} className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
            {order.map((id) => {
              const Icon = TOOL_ICON[id];
              return (
                <button key={id} type="button" role="tab" aria-selected={tool === id} onClick={() => pick(id)}
                  className={cx('inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium', tool === id ? 'bg-brand-500/15 text-brand-500' : 'text-ink-300 hover:bg-ink-800')}>
                  <Icon className="size-4" /> <span className="inline-block first-letter:uppercase">{t(TOOL_NAMES[id])}</span>
                </button>
              );
            })}
          </div>
          <button type="button" aria-label={t('Fechar')} onClick={() => setOpen(false)} className="rounded-full p-1.5 text-ink-400 hover:bg-ink-800 hover:text-ink-100"><X className="size-5" /></button>
        </div>
        {/* Cada ferramenta só monta quando é aberta pela primeira vez, e depois fica guardada. */}
        {used.has('calculadora') && <div hidden={tool !== 'calculadora'}><Calculator /></div>}
        {used.has('terminal') && <div hidden={tool !== 'terminal'}><CodeTerminal initialLang={detected.codeLang ?? 'python'} lessonTitle={lessonTitle} lessonText="" /></div>}
        {used.has('tradutor') && <div hidden={tool !== 'tradutor'}><Translator studied={detected.language ?? 'en'} /></div>}
        {used.has('tabuleiro') && <div hidden={tool !== 'tabuleiro'}><ChessBoard /></div>}
      </div>
    </>
  );
}
