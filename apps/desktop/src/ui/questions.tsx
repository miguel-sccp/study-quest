import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, X } from 'lucide-react';
import { splitBlankTemplate, tidyMath, type Answer, type Question } from '@sq/core';
import { InlineMd, Markdown } from './Markdown';
import { renderMathFragment } from './mathFragment';
import { cx, Input, Select, Textarea } from './kit';
import { NoCopy } from './NoCopy';
import { t, tk } from '../lib/i18n';

/** Deterministic shuffle so options keep their order while a question is on screen. */
function seededShuffle<T>(xs: T[], seed: string): T[] {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const j = Math.abs(h) % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export const TYPE_LABEL: Record<Question['type'], string> = {
  multiple_choice: tk('Múltipla escolha'),
  true_false: tk('Verdadeiro ou falso'),
  fill_blank: tk('Complete'),
  short_answer: tk('Resposta curta'),
  numeric: tk('Cálculo'),
  ordering: tk('Ordene as etapas'),
  matching: tk('Associe'),
  find_error: tk('Encontre o erro'),
  essay: tk('Dissertativa'),
};

export interface QuestionInputProps {
  q: Question;
  /** Locked after submission; shows correctness marks. */
  locked: boolean;
  correct?: boolean;
  onChange: (a: Answer | null) => void;
  onSubmit?: () => void;
}

/** Renders the statement and the right input for each question type. Emits a complete Answer or null. */
export function QuestionInput({ q, locked, onChange, onSubmit }: QuestionInputProps) {
  // Texto da questão não pode ser selecionado nem copiado; os campos de resposta continuam normais.
  return (
    <NoCopy className="space-y-5">
      {q.context && (
        <div className="rounded-xl border border-ink-700 bg-ink-900/70 p-4 text-sm">
          <Markdown>{q.context}</Markdown>
        </div>
      )}
      {q.type !== 'fill_blank' && <Markdown className="text-[22px] font-semibold leading-snug tracking-[-0.015em] text-ink-100">{tidyMath(q.prompt)}</Markdown>}
      {q.type === 'fill_blank' && q.prompt && <div className="text-[15px] text-ink-400"><InlineMd inherit>{tidyMath(q.prompt)}</InlineMd></div>}
      <Body key={q.id} q={q} locked={locked} onChange={onChange} onSubmit={onSubmit} />
    </NoCopy>
  );
}

function Body({ q, locked, onChange, onSubmit }: QuestionInputProps) {
  const enter = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && onSubmit) {
      e.preventDefault();
      onSubmit();
    }
  };
  switch (q.type) {
    case 'multiple_choice':
      return <MultipleChoice q={q} locked={locked} onChange={onChange} />;
    case 'true_false':
      return <TrueFalse q={q} locked={locked} onChange={onChange} />;
    case 'fill_blank':
      return <FillBlank q={q} locked={locked} onChange={onChange} onKeyDown={enter} />;
    case 'short_answer':
      return <TextAnswer locked={locked} placeholder={t('Digite sua resposta')} onKeyDown={enter} onText={(s) => onChange(s.trim() ? { type: 'short_answer', text: s } : null)} />;
    case 'numeric':
      return (
        <div className="flex items-center gap-3">
          <TextAnswer locked={locked} placeholder={t('Ex.: 3,5 ou 7/2')} inputMode="decimal" onKeyDown={enter} onText={(s) => onChange(s.trim() ? { type: 'numeric', text: s } : null)} />
          {q.unit && <span className="text-ink-300">{q.unit}</span>}
        </div>
      );
    case 'ordering':
      return <Ordering q={q} locked={locked} onChange={onChange} />;
    case 'matching':
      return <Matching q={q} locked={locked} onChange={onChange} />;
    case 'find_error':
      return <FindError q={q} locked={locked} onChange={onChange} />;
    case 'essay':
      return <EssayInput locked={locked} onChange={onChange} />;
  }
}

function TextAnswer({ locked, onText, ...rest }: { locked: boolean; onText: (t: string) => void } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <Input autoFocus disabled={locked} className="h-12 max-w-md text-base" onChange={(e) => onText(e.target.value)} {...rest} />;
}

function Choice({ selected, locked, children, onClick, mark, kbd }: { selected: boolean; locked: boolean; children: React.ReactNode; onClick: () => void; mark?: 'right' | 'wrong'; kbd?: string }) {
  return (
    <button
      type="button"
      disabled={locked}
      onClick={onClick}
      className={cx(
        'flex w-full items-center gap-3 rounded-xl border-2 px-4 py-3 text-left transition-colors',
        mark === 'right' && 'border-brand-400 bg-brand-500/10',
        mark === 'wrong' && 'border-danger-400 bg-danger-500/10',
        !mark && selected && 'border-info-400 bg-info-400/10',
        !mark && !selected && 'border-ink-600 hover:border-ink-500 hover:bg-ink-800',
        locked && 'cursor-default',
      )}
    >
      {kbd && <span className="grid size-6 shrink-0 place-items-center rounded-md border border-ink-500 text-[11px] font-semibold text-ink-400">{kbd}</span>}
      <span className="min-w-0 flex-1">{children}</span>
      {mark === 'right' && <Check className="size-5 text-brand-400" />}
      {mark === 'wrong' && <X className="size-5 text-danger-400" />}
    </button>
  );
}

function MultipleChoice({ q, locked, onChange }: { q: Extract<Question, { type: 'multiple_choice' }>; locked: boolean; onChange: QuestionInputProps['onChange'] }) {
  const opts = useMemo(() => seededShuffle(q.options, q.id), [q]);
  const multi = q.correctOptionIds.length > 1;
  const [sel, setSel] = useState<string[]>([]);
  const toggle = (id: string) => {
    const next = multi ? (sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]) : [id];
    setSel(next);
    onChange(next.length ? { type: 'multiple_choice', optionIds: next } : null);
  };
  useEffect(() => {
    if (locked) return;
    const h = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= opts.length && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) toggle(opts[n - 1]!.id);
    };
    addEventListener('keydown', h);
    return () => removeEventListener('keydown', h);
  });
  return (
    <div className="space-y-2.5">
      {multi && <div className="text-xs font-medium text-ink-400">{t('Selecione todas as corretas.')}</div>}
      {opts.map((o, i) => (
        <Choice key={o.id} kbd={String(i + 1)} selected={sel.includes(o.id)} locked={locked} onClick={() => toggle(o.id)} mark={locked ? (q.correctOptionIds.includes(o.id) ? 'right' : sel.includes(o.id) ? 'wrong' : undefined) : undefined}>
          <InlineMd>{o.text}</InlineMd>
        </Choice>
      ))}
    </div>
  );
}

function TrueFalse({ q, locked, onChange }: { q: Extract<Question, { type: 'true_false' }>; locked: boolean; onChange: QuestionInputProps['onChange'] }) {
  const [v, setV] = useState<boolean | null>(null);
  return (
    <div className="grid max-w-md grid-cols-2 gap-3">
      {[true, false].map((b) => (
        <Choice key={String(b)} selected={v === b} locked={locked} onClick={() => { setV(b); onChange({ type: 'true_false', value: b }); }} mark={locked ? (q.answer === b ? 'right' : v === b ? 'wrong' : undefined) : undefined}>
          <span className="font-semibold">{b ? t('Verdadeiro') : t('Falso')}</span>
        </Choice>
      ))}
    </div>
  );
}

function FillBlank({ q, locked, onChange, onKeyDown }: { q: Extract<Question, { type: 'fill_blank' }>; locked: boolean; onChange: QuestionInputProps['onChange']; onKeyDown: (e: React.KeyboardEvent) => void }) {
  const [vals, setVals] = useState<string[]>(() => q.blanks.map(() => ''));
  // Texto, pedaços de fórmula (desenhados com KaTeX) e lacunas, também quando a lacuna fica dentro da fórmula.
  const segs = useMemo(() => splitBlankTemplate(q.template, q.blanks.length), [q.template, q.blanks.length]);
  return (
    <div className="text-[17px] leading-[2.6rem] text-ink-100">
      {segs.map((seg, i) => {
        if (seg.kind === 'text') return <span key={i}>{seg.text}</span>;
        if (seg.kind === 'math') return <MathBit key={i} tex={seg.tex} />;
        const idx = seg.index;
        const width = Math.max(6, ...(q.blanks[idx]?.accepted ?? ['']).map((a) => a.length)) + 2;
        return (
          <input
            key={i}
            aria-label={t('Lacuna {n}', { n: idx + 1 })}
            autoFocus={idx === 0}
            disabled={locked}
            onKeyDown={onKeyDown}
            value={vals[idx] ?? ''}
            onChange={(e) => {
              const next = [...vals];
              next[idx] = e.target.value;
              setVals(next);
              onChange(next.every((x) => x.trim()) ? { type: 'fill_blank', values: next } : null);
            }}
            style={{ width: `${width}ch` }}
            className="mx-1 inline-block h-9 rounded-lg border-b-2 border-ink-400 bg-ink-800 px-2 text-center text-[16px] focus:border-brand-400 focus:outline-none"
          />
        );
      })}
    </div>
  );
}

/** Pedaço de fórmula entre lacunas; se o KaTeX não conseguir, mostra texto legível (nunca o código). */
function MathBit({ tex }: { tex: string }) {
  const r = useMemo(() => renderMathFragment(tex), [tex]);
  if ('html' in r) return <span className="mx-0.5 text-[1.05em]" dangerouslySetInnerHTML={{ __html: r.html }} />;
  return <span className="mx-0.5">{r.text}</span>;
}

function Ordering({ q, locked, onChange }: { q: Extract<Question, { type: 'ordering' }>; locked: boolean; onChange: QuestionInputProps['onChange'] }) {
  const [items, setItems] = useState(() => {
    let s = seededShuffle(q.items, q.id);
    if (s.every((x, i) => x.id === q.items[i]!.id) && s.length > 1) s = [...s.slice(1), s[0]!];
    return s;
  });
  useEffect(() => onChange({ type: 'ordering', itemIds: items.map((i) => i.id) }), [items]); // eslint-disable-line react-hooks/exhaustive-deps
  // Etapa que acabou de mudar de lugar: fica destacada um instante, para o aluno ver o que aconteceu.
  const [moved, setMoved] = useState<string | null>(null);
  useEffect(() => {
    if (!moved) return;
    const timer = setTimeout(() => setMoved(null), 700);
    return () => clearTimeout(timer);
  }, [moved]);
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j]!, next[i]!];
    setItems(next);
    setMoved(next[j]!.id);
  };
  const arrow = 'grid size-10 place-items-center rounded-xl border border-ink-600 bg-ink-800 text-ink-200 hover:bg-ink-700 active:bg-ink-600 disabled:border-transparent disabled:bg-transparent disabled:opacity-25';
  return (
    <div>
      {!locked && <p className="mb-2 text-[13px] text-ink-400">{t('Use as setas para subir ou descer cada etapa até ficar na ordem certa (a 1ª no topo).')}</p>}
      <ol className="space-y-2">
        {items.map((it, i) => (
          <li key={it.id} className={cx('flex items-center gap-3 rounded-xl border-2 px-3 py-2.5 transition-colors duration-300', locked ? (q.items[i]!.id === it.id ? 'border-brand-400/70' : 'border-danger-400/70') : moved === it.id ? 'border-brand-500 bg-brand-500/10' : 'border-ink-600 bg-ink-850')}>
            <span className="w-6 shrink-0 text-center text-sm font-semibold text-ink-400">{i + 1}</span>
            <span className="min-w-0 flex-1"><InlineMd>{it.text}</InlineMd></span>
            {!locked && (
              <span className="flex shrink-0 gap-1.5">
                <button type="button" aria-label={t('Subir esta etapa')} onClick={() => move(i, -1)} disabled={i === 0} className={arrow}><ArrowUp className="size-5" /></button>
                <button type="button" aria-label={t('Descer esta etapa')} onClick={() => move(i, 1)} disabled={i === items.length - 1} className={arrow}><ArrowDown className="size-5" /></button>
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Matching({ q, locked, onChange }: { q: Extract<Question, { type: 'matching' }>; locked: boolean; onChange: QuestionInputProps['onChange'] }) {
  const rights = useMemo(() => seededShuffle(q.pairs.map((p) => p.right), q.id + 'r'), [q]);
  const [sel, setSel] = useState<string[]>(() => q.pairs.map(() => ''));
  return (
    <div className="space-y-2.5">
      {q.pairs.map((p, i) => (
        <div key={i} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="rounded-xl border border-ink-600 bg-ink-850 px-3 py-2.5 text-sm"><InlineMd>{p.left}</InlineMd></div>
          <span className="text-ink-500">→</span>
          <Select
            aria-label={t('Par para {item}', { item: p.left })}
            disabled={locked}
            value={sel[i]}
            className={cx(locked && (sel[i] === p.right ? 'border-brand-400' : 'border-danger-400'))}
            onChange={(e) => {
              const next = [...sel];
              next[i] = e.target.value;
              setSel(next);
              onChange(next.every(Boolean) ? { type: 'matching', rightForLeft: next } : null);
            }}
          >
            <option value="">{t('Escolha…')}</option>
            {rights.map((r) => <option key={r} value={r}>{r}</option>)}
          </Select>
        </div>
      ))}
    </div>
  );
}

function FindError({ q, locked, onChange }: { q: Extract<Question, { type: 'find_error' }>; locked: boolean; onChange: QuestionInputProps['onChange'] }) {
  const [sel, setSel] = useState<number | null>(null);
  return (
    <div className="space-y-2">
      <div className="text-xs font-medium text-ink-400">{t('Clique no passo que contém o erro.')}</div>
      {q.steps.map((s, i) => (
        <Choice key={i} kbd={String(i + 1)} selected={sel === i} locked={locked} onClick={() => { setSel(i); onChange({ type: 'find_error', stepIndex: i }); }} mark={locked ? (q.wrongStepIndex === i ? 'right' : sel === i ? 'wrong' : undefined) : undefined}>
          <InlineMd>{s}</InlineMd>
        </Choice>
      ))}
    </div>
  );
}

function EssayInput({ locked, onChange }: { locked: boolean; onChange: QuestionInputProps['onChange'] }) {
  return <Textarea autoFocus disabled={locked} rows={6} placeholder={t('Escreva sua resposta com suas palavras…')} onChange={(e) => onChange(e.target.value.trim() ? { type: 'essay', text: e.target.value } : null)} />;
}
