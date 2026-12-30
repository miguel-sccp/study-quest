import { createContext, useCallback, useContext, useEffect, useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { X, Loader2 } from 'lucide-react';
import { t } from '../lib/i18n';

export function cx(...xs: (string | false | null | undefined)[]) {
  return xs.filter(Boolean).join(' ');
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'boss';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand-500 text-on-brand hover:bg-brand-600 active:scale-[0.98]',
  secondary: 'bg-ink-800 text-ink-100 hover:bg-ink-700 active:scale-[0.98]',
  ghost: 'text-ink-200 hover:bg-ink-800',
  danger: 'bg-danger-500/12 text-danger-400 hover:bg-danger-500/20',
  boss: 'bg-boss-500 text-white hover:bg-boss-400 active:scale-[0.98]',
};

export function Button({ variant = 'primary', size = 'md', loading, className, children, disabled, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cx(
        'inline-flex select-none items-center justify-center gap-2 rounded-[10px] font-titulo font-bold transition-[background,transform] duration-150 disabled:cursor-not-allowed disabled:opacity-45',
        size === 'sm' && 'h-8 px-3.5 text-[14px] max-md:h-9',
        size === 'md' && 'h-10 px-4 text-[15px]',
        size === 'lg' && 'h-[52px] px-6 text-[18px]',
        VARIANTS[variant],
        className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest} className={cx('rounded-lg border border-ink-700 bg-folha p-5', className)}>
      {children}
    </div>
  );
}

export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('mb-3 flex items-center justify-between gap-3', className)}>
      <h2 className="text-[22px] font-bold tracking-[-0.01em] text-ink-100">{children}</h2>
      {action}
    </div>
  );
}

export function Progress({ value, className, color = 'brand' }: { value: number; className?: string; color?: 'brand' | 'xp' | 'boss' | 'danger' }) {
  const c = { brand: 'bg-brand-500', xp: 'bg-xp-500', boss: 'bg-boss-500', danger: 'bg-danger-500' }[color];
  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-ink-700', className)} role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx('h-full rounded-full transition-[width] duration-500 ease-out', c)} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}

export function Ring({ value, size = 56, stroke = 6, color = 'var(--color-brand-500)', children }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--color-ink-700)" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, value)))} style={{ transition: 'stroke-dashoffset 600ms ease-out' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-xs font-semibold">{children}</div>
    </div>
  );
}

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'brand' | 'xp' | 'boss' | 'danger' | 'info'; className?: string }) {
  const t = {
    neutral: 'bg-ink-800 text-ink-300',
    brand: 'bg-brand-500/12 text-brand-300',
    xp: 'bg-xp-500/15 text-xp-400',
    boss: 'bg-boss-500/15 text-boss-400',
    danger: 'bg-danger-500/15 text-danger-400',
    info: 'bg-info-400/15 text-info-400',
  }[tone];
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', t, className)}>{children}</span>;
}

/** Tem janela aberta por cima? A de ferramentas fica montada e escondida (`hidden`), e essa não conta. */
export const dialogOpen = () => Array.from(document.querySelectorAll<HTMLElement>('[role=dialog]')).some((d) => !d.hidden);

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', h);
    return () => removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-end overscroll-contain bg-black/40 backdrop-blur-sm sm:place-items-center sm:p-4" onMouseDown={onClose}>
      {/* No celular abre como "folha" que sobe de baixo (igual app); no computador, no meio da tela. */}
      <div role="dialog" aria-modal="true" className={cx('animate-pop flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-ink-700 bg-ink-900 pb-[env(safe-area-inset-bottom)] shadow-[0_20px_60px_-15px_rgba(0,0,0,0.35)] sm:max-h-[90dvh] sm:rounded-2xl sm:pb-0', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 pb-2 pt-4">
          <h3 className="text-[21px] font-bold tracking-[-0.01em]">{title}</h3>
          <button aria-label={t('Fechar')} onClick={onClose} className="rounded-full p-1.5 text-ink-400 hover:bg-ink-800 hover:text-ink-100"><X className="size-4" /></button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 px-5 pb-5 pt-3">{footer}</div>}
      </div>
    </div>
  );
}

const inputCls = 'w-full rounded-lg border border-ink-600 bg-ink-900 px-3 py-2 text-sm text-ink-100 placeholder:text-ink-500 focus:border-brand-500 focus:outline-none focus:ring-3 focus:ring-brand-500/20';
export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputCls, 'h-10', props.className)} />;
}
export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cx(inputCls, props.className)} />;
}
export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx(inputCls, 'h-10', props.className)} />;
}
/**
 * Labelled form row. Use `group` when the content is a set of buttons/checkboxes: a
 * wrapping <label> would forward clicks on the caption to the first control.
 */
export function Field({ label, hint, children, className, group }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string; group?: boolean }) {
  const id = useId();
  if (group) {
    return (
      <div role="group" aria-labelledby={id} className={cx('block', className)}>
        <span id={id} className="mb-1.5 block text-sm font-medium text-ink-200">{label}</span>
        {children}
        {hint && <span className="mt-1 block text-xs text-ink-400">{hint}</span>}
      </div>
    );
  }
  return (
    <label className={cx('block', className)}>
      <span className="mb-1.5 block text-sm font-medium text-ink-200">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-400">{hint}</span>}
    </label>
  );
}

export function Empty({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed border-ink-600 px-6 py-12 text-center">
      {icon && <div className="mb-3 text-ink-400">{icon}</div>}
      <h3 className="text-[24px] font-bold leading-tight tracking-[-0.01em] text-ink-100">{title}</h3>
      {children && <div className="mt-1.5 max-w-md text-[15px] text-ink-400">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-ink-400">
      <Loader2 className="size-4 animate-spin" /> {label ?? t('Carregando…')}
    </div>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  return <div className="rounded-xl border border-danger-500/30 bg-danger-500/10 px-4 py-3 text-sm text-danger-400">{String((error as Error)?.message ?? error)}</div>;
}

// ── Toasts ───────────────────────────────────────────────────────────────────
interface Toast { id: number; text: ReactNode; tone: 'brand' | 'xp' | 'danger' | 'info' }
const ToastCtx = createContext<(text: ReactNode, tone?: Toast['tone']) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: ReactNode, tone: Toast['tone'] = 'brand') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      {/* Abaixo da barra do topo, e sem segurar o toque: o aviso não cobre os botões da lição. */}
      <div className="pointer-events-none fixed inset-x-4 top-[calc(env(safe-area-inset-top)+4.25rem)] z-[60] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-5" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={cx('animate-fade-up rounded-xl border bg-ink-900 px-4 py-3 text-sm font-medium shadow-[0_10px_30px_-10px_rgba(0,0,0,0.3)]',
            t.tone === 'danger' ? 'border-danger-500/30 text-danger-400' : t.tone === 'xp' ? 'border-xp-500/30 text-xp-400' : t.tone === 'info' ? 'border-info-400/30 text-info-400' : 'border-brand-500/30 text-brand-300')}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/** App mark: a green apple (school, learning) on a white tile. Same art as the app icon. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <rect x=".5" y=".5" width="63" height="63" rx="14.5" fill="#fff" stroke="#d9d9de" />
      <path d="M32 23C27.5 19.5 16.5 18.5 14.8 30.5 13.3 41 20 51.5 26 52c2.6.2 4-1 6-1s3.4 1.2 6 1c6-.5 12.7-11 11.2-21.5C47.5 18.5 36.5 19.5 32 23z" fill="#1fa463" />
      <path d="M34 17c.5-5.5 5-8.5 10.5-8-.5 5.5-5 8.5-10.5 8z" fill="#157a4c" />
      <path d="M32 23c0-3 .5-5.5 1.5-7.5" stroke="#157a4c" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M20.5 31c.5-3.5 2.5-5.5 5-6" stroke="#fff" strokeOpacity=".7" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}
