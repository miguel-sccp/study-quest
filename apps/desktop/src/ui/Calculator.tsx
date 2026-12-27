import { useState } from 'react';
import { Calculator as CalcIcon, X } from 'lucide-react';
import { CalcError, calculate, formatNumber } from '../lib/calc';
import { cx } from './kit';
import { t } from '../lib/i18n';

const KEYS = ['7', '8', '9', '÷', '(', '4', '5', '6', '×', ')', '1', '2', '3', '−', '^', '0', ',', 'π', '+', '√'];
const FNS = ['sen(', 'cos(', 'tg(', 'log(', 'ln(', '!', '%'];

/** Calculadorazinha das lições de matemática, física e química. */
export function Calculator({ onClose }: { onClose?: () => void }) {
  const [expr, setExpr] = useState('');
  const [deg, setDeg] = useState(true);
  const [tape, setTape] = useState<{ expr: string; result: string }[]>([]);
  const [error, setError] = useState('');

  let preview = '';
  try {
    if (expr.trim()) preview = formatNumber(calculate(expr, deg));
  } catch {
    preview = '';
  }

  function equals() {
    try {
      const r = formatNumber(calculate(expr, deg));
      setTape((tp) => [{ expr, result: r }, ...tp].slice(0, 8));
      setExpr(r.replace(/\./g, ''));
      setError('');
    } catch (e) {
      setError(e instanceof CalcError ? e.message : t('Não deu para calcular.'));
    }
  }

  return (
    <section aria-label={t('Calculadorazinha')} className="mt-12 overflow-hidden rounded-2xl border border-ink-700 bg-ink-850">
      <div className="flex items-center gap-2 border-b border-ink-700 px-4 py-3">
        <CalcIcon className="size-4 text-brand-400" />
        <span className="inline-block text-[14px] font-semibold first-letter:uppercase">{t('calculadorazinha')}</span>
        <span className="flex-1" />
        <button onClick={() => setDeg((d) => !d)} className="rounded-lg border border-ink-700 px-2 py-0.5 text-[12px] text-ink-300 hover:text-ink-100" aria-label={deg ? t('Ângulos em graus; trocar para radianos') : t('Ângulos em radianos; trocar para graus')}>
          {deg ? t('graus') : t('radianos')}
        </button>
        {onClose && <button aria-label={t('Fechar calculadorazinha')} onClick={onClose} className="rounded-full p-1 text-ink-400 hover:bg-ink-800 hover:text-ink-100"><X className="size-4" /></button>}
      </div>
      <div className="p-4">
        <input aria-label={t('Conta')} value={expr} inputMode="decimal" autoComplete="off" spellCheck={false}
          onChange={(e) => { setExpr(e.target.value); setError(''); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); equals(); } }}
          placeholder={t('Ex.: 2^10 + sen(30) ou 9,8 × 3²')}
          className="w-full rounded-xl bg-ink-900 px-4 py-3 font-mono text-[18px] text-ink-100 outline-none" />
        <div className="mt-1 h-6 px-1 text-right font-mono text-[15px] text-ink-400" aria-live="polite">
          {error ? <span className="text-danger-400">{error}</span> : preview && `= ${preview}`}
        </div>
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {KEYS.map((k) => (
            <button key={k} type="button" onClick={() => setExpr((x) => x + (k === '√' ? '√(' : k))}
              className={cx('h-11 rounded-xl text-[17px] font-medium', /\d|,/.test(k) ? 'bg-ink-800 text-ink-100' : 'bg-ink-900 text-brand-400', 'hover:brightness-110')}>{k}</button>
          ))}
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {FNS.map((k) => (
            <button key={k} type="button" onClick={() => setExpr((x) => x + k)} className="h-9 flex-1 rounded-xl bg-ink-900 px-2 text-[14px] text-ink-300 hover:text-ink-100">{k.replace('(', '')}</button>
          ))}
        </div>
        <div className="mt-1.5 grid grid-cols-3 gap-1.5">
          <button type="button" onClick={() => { setExpr(''); setError(''); }} className="h-11 rounded-xl bg-ink-900 text-[15px] text-ink-300">{t('Limpar')}</button>
          <button type="button" onClick={() => setExpr((x) => x.slice(0, -1))} className="h-11 rounded-xl bg-ink-900 text-[15px] text-ink-300">{t('Apagar')}</button>
          <button type="button" onClick={equals} className="h-11 rounded-xl bg-brand-500 text-[18px] font-semibold text-on-brand">=</button>
        </div>
        {tape.length > 0 && (
          <ul className="mt-3 space-y-1 font-mono text-[13px] text-ink-400">
            {tape.map((item, k) => (
              <li key={k}><button type="button" className="hover:text-ink-100" onClick={() => setExpr(item.expr)}>{item.expr} = <span className="text-ink-200">{item.result}</span></button></li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
