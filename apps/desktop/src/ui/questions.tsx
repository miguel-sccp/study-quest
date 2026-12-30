import { useEffect, useMemo, useState, useLayoutEffect } from 'react';
import { ArrowDown, ArrowUp, Check, X } from 'lucide-react';
import { blankPrompt, grade, latexToReadable, splitBlankTemplate, type Answer, type Question } from '@sq/core';
import { InlineMd, Markdown } from './Markdown';
import { renderMathFragment } from './mathFragment';
import { cx, Input, Select, Textarea, dialogOpen } from './kit';
import { NoCopy } from './NoCopy';
import { QuestionFigure } from './Figure';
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
  /** Resposta de antes: ao tentar de novo ou voltar para a questão, o que o aluno fez continua lá. */
  initial?: Answer | null;
  onChange: (a: Answer | null) => void;
  onSubmit?: () => void;
}

/** Renders the statement and the right input for each question type. Emits a complete Answer or null. */
export function QuestionInput({ q, locked, initial, onChange, onSubmit }: QuestionInputProps) {
  // Questões antigas às vezes repetem no enunciado a frase da lacuna, com {{0}} e tudo.
  const blankIntro = q.type === 'fill_blank' ? blankPrompt(q.prompt, q.template) || t('Complete:') : '';
  // Texto da questão não pode ser selecionado nem copiado; os campos de resposta continuam normais.
  return (
    <NoCopy className="space-y-5">
      {q.context && (
        <div className="border-l-4 border-ink-600 py-1 pl-4 text-[15px]">
          <Markdown>{q.context}</Markdown>
        </div>
      )}
      {q.type !== 'fill_blank' && <Markdown className="font-titulo text-[25px] font-bold leading-[1.22] tracking-[-0.01em] text-ink-100">{q.prompt}</Markdown>}
      {q.type === 'fill_blank' && <div className="font-titulo text-[20px] font-bold leading-snug text-ink-100"><InlineMd inherit>{blankIntro}</InlineMd></div>}
      {q.figure && <QuestionFigure figure={q.figure} />}
      <Body key={q.id} q={q} locked={locked} initial={initial} onChange={onChange} onSubmit={onSubmit} />
    </NoCopy>
  );
}

function Body({ q, locked, initial, onChange, onSubmit }: QuestionInputProps) {
  const was = initial?.type === q.type ? initial : null;
  const enter = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && onSubmit) {
      e.preventDefault();
      onSubmit();
    }
  };
  switch (q.type) {
    case 'multiple_choice':
      return <MultipleChoice q={q} locked={locked} was={was?.type === 'multiple_choice' ? was.optionIds : []} onChange={onChange} onSubmit={onSubmit} />;
    case 'true_false':
      return <TrueFalse q={q} locked={locked} was={was?.type === 'true_false' ? was.value : null} onChange={onChange} onSubmit={onSubmit} />;
    case 'fill_blank':
      return <FillBlank q={q} locked={locked} was={was?.type === 'fill_blank' ? was.values : null} onChange={onChange} onKeyDown={enter} />;
    case 'short_answer':
      return <TextAnswer locked={locked} defaultValue={was?.type === 'short_answer' ? was.text : ''} placeholder={t('Digite sua resposta')} onKeyDown={enter} onText={(s) => onChange(s.trim() ? { type: 'short_answer', text: s } : null)} />;
    case 'numeric':
      return (
        <div className="flex items-center gap-3">
          <TextAnswer locked={locked} defaultValue={was?.type === 'numeric' ? was.text : ''} placeholder={t('Ex.: 3,5 ou 7/2')} onKeyDown={enter} onText={(s) => onChange(s.trim() ? { type: 'numeric', text: s } : null)} />
          {q.unit && <span className="text-ink-300">{q.unit}</span>}
        </div>
      );
    case 'ordering':
      return <Ordering q={q} locked={locked} was={was?.type === 'ordering' ? was.itemIds : null} onChange={onChange} />;
    case 'matching':
      return <Matching q={q} locked={locked} was={was?.type === 'matching' ? was.rightForLeft : null} onChange={onChange} />;
    case 'find_error':
      return <FindError q={q} locked={locked} was={was?.type === 'find_error' ? was.stepIndex : null} onChange={onChange} onSubmit={onSubmit} />;
    case 'essay':
      return <EssayInput locked={locked} was={was?.type === 'essay' ? was.text : ''} onChange={onChange} />;
  }
}

function TextAnswer({ locked, onText, ...rest }: { locked: boolean; onText: (t: string) => void } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <Input autoFocus disabled={locked} className="h-14 max-w-md text-[19px]" onChange={(e) => onText(e.target.value)} {...rest} />;
}

/** Enter verifica a resposta marcada (com o foco no botão, o Enter padrão só marcaria de novo). */
function useEnterToSubmit(active: boolean, onSubmit?: () => void) {
  // Antes de pintar: quem marca e aperta Enter em seguida não perde a tecla.
  useLayoutEffect(() => {
    if (!active || !onSubmit) return;
    const h = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      // Outro botão com foco (dica, sair, Verificar) e campos de texto cuidam do próprio Enter; janela aberta também.
      if (el?.closest?.('input,textarea,select,a,button:not([data-choice]),[role=dialog]') || dialogOpen()) return;
      e.preventDefault();
      onSubmit();
    };
    addEventListener('keydown', h);
    return () => removeEventListener('keydown', h);
  }, [active, onSubmit]);
}

/** Letra ou número da opção marca ela (fora de campo de texto e sem janela aberta). */
function useChoiceKeys(active: boolean, count: number, pick: (index: number) => void) {
  useLayoutEffect(() => {
    if (!active) return;
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || dialogOpen() || (e.target as HTMLElement | null)?.closest?.('input,textarea,select')) return;
      const n = choiceIndexForKey(e.key, count);
      if (n >= 0) pick(n);
    };
    addEventListener('keydown', h);
    return () => removeEventListener('keydown', h);
  });
}

/** Tecla da opção: a letra que aparece nela (A, B, C…) ou o número da posição. -1 se não for nenhuma. */
export function choiceIndexForKey(key: string, count: number): number {
  const n = /^[1-9]$/.test(key) ? Number(key) - 1 : /^[a-z]$/i.test(key) ? key.toLowerCase().charCodeAt(0) - 97 : -1;
  return n >= 0 && n < count ? n : -1;
}

/** Bolinha do cartão-resposta: ao marcar, é pintada como se fosse a caneta. */
export function Bubble({ children }: { children?: React.ReactNode }) {
  return (
    <span className="sq-bola">
      {children}
      <svg viewBox="0 0 36 36" aria-hidden="true"><path pathLength="1" d="M9 13 L24 7 L8 20 L29 12 L10 27 L30 19 L16 30 L28 26" /></svg>
    </span>
  );
}

function Choice({ selected, locked, children, onClick, mark, kbd }: { selected: boolean; locked: boolean; children: React.ReactNode; onClick: () => void; mark?: 'right' | 'wrong'; kbd?: string }) {
  return (
    <button
      type="button"
      data-choice
      data-marcada={selected || mark === 'right'}
      data-marca={mark === 'right' ? 'certa' : mark === 'wrong' ? 'errada' : undefined}
      aria-pressed={selected}
      disabled={locked}
      onClick={onClick}
      className="sq-op"
    >
      <Bubble>{kbd}</Bubble>
      <span className={cx('min-w-0 flex-1 text-[17px]', selected && 'font-semibold')}>{children}</span>
      {mark === 'right' && <Check aria-hidden className="size-6 shrink-0 text-brand-400" strokeWidth={2.6} />}
      {mark === 'wrong' && <X aria-hidden className="size-6 shrink-0 text-danger-400" strokeWidth={2.6} />}
    </button>
  );
}

function MultipleChoice({ q, locked, was, onChange, onSubmit }: { q: Extract<Question, { type: 'multiple_choice' }>; locked: boolean; was: string[]; onChange: QuestionInputProps['onChange']; onSubmit?: () => void }) {
  const opts = useMemo(() => seededShuffle(q.options, q.id), [q]);
  const multi = q.correctOptionIds.length > 1;
  const [sel, setSel] = useState<string[]>(was);
  useEnterToSubmit(!locked && sel.length > 0, onSubmit);
  const toggle = (id: string) => {
    const next = multi ? (sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]) : [id];
    setSel(next);
    onChange(next.length ? { type: 'multiple_choice', optionIds: next } : null);
  };
  useChoiceKeys(!locked, opts.length, (n) => toggle(opts[n]!.id));
  return (
    <div>
      {multi && <div className="mb-2 text-[14px] font-medium text-ink-400">{t('Selecione todas as corretas.')}</div>}
      {opts.map((o, i) => (
        <Choice key={o.id} kbd={String.fromCharCode(65 + i)} selected={sel.includes(o.id)} locked={locked} onClick={() => toggle(o.id)} mark={locked ? (q.correctOptionIds.includes(o.id) || (!multi && sel.includes(o.id) && grade(q, { type: 'multiple_choice', optionIds: [o.id] }).correct) ? 'right' : sel.includes(o.id) ? 'wrong' : undefined) : undefined}>
          <InlineMd>{o.text}</InlineMd>
        </Choice>
      ))}
    </div>
  );
}

function TrueFalse({ q, locked, was, onChange, onSubmit }: { q: Extract<Question, { type: 'true_false' }>; locked: boolean; was: boolean | null; onChange: QuestionInputProps['onChange']; onSubmit?: () => void }) {
  const [v, setV] = useState<boolean | null>(was);
  const pick = (b: boolean) => { setV(b); onChange({ type: 'true_false', value: b }); };
  useChoiceKeys(!locked, 2, (n) => pick(n === 0));
  useEnterToSubmit(!locked && v !== null, onSubmit);
  return (
    <div>
      {[true, false].map((b) => (
        <Choice key={String(b)} kbd={b ? '1' : '2'} selected={v === b} locked={locked} onClick={() => pick(b)} mark={locked ? (q.answer === b ? 'right' : v === b ? 'wrong' : undefined) : undefined}>
          <span className="font-semibold">{b ? t('Verdadeiro') : t('Falso')}</span>
        </Choice>
      ))}
    </div>
  );
}

function FillBlank({ q, locked, was, onChange, onKeyDown }: { q: Extract<Question, { type: 'fill_blank' }>; locked: boolean; was: string[] | null; onChange: QuestionInputProps['onChange']; onKeyDown: (e: React.KeyboardEvent) => void }) {
  const [vals, setVals] = useState<string[]>(() => q.blanks.map((_, i) => was?.[i] ?? ''));
  // Texto, pedaços de fórmula (desenhados com KaTeX) e lacunas, também quando a lacuna fica dentro da fórmula.
  const segs = useMemo(() => splitBlankTemplate(q.template, q.blanks.length), [q.template, q.blanks.length]);
  return (
    <div className="text-[17px] leading-[2.6rem] text-ink-100">
      {segs.map((seg, i) => {
        if (seg.kind === 'text') return <span key={i}>{seg.text}</span>;
        if (seg.kind === 'math') return <MathBit key={i} tex={seg.tex} />;
        const idx = seg.index;
        const width = blankWidth(q.blanks[idx]?.accepted ?? [], vals[idx] ?? '');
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
            // A largura cresce com o que o aluno escreve, até a linha inteira.
            style={{ width: `calc(${width}ch + 1.25rem)` }}
            className="mx-1 inline-block h-9 max-w-full rounded-lg border-b-2 border-ink-400 bg-ink-800 px-2 text-center text-[16px] focus:border-brand-400 focus:outline-none"
          />
        );
      })}
    </div>
  );
}

/** Largura da lacuna em letras: cabe a maior resposta aceita (sem dar a dica do tamanho exato) e o que já foi digitado. */
export function blankWidth(accepted: string[], typed: string): number {
  const longest = Math.max(0, ...accepted.map((a) => a.length));
  return Math.max(8, Math.ceil(longest / 4) * 4, typed.length + 1);
}

/** Pedaço de fórmula entre lacunas; se o KaTeX não conseguir, mostra texto legível (nunca o código). */
function MathBit({ tex }: { tex: string }) {
  const r = useMemo(() => renderMathFragment(tex), [tex]);
  if ('html' in r) return <span className="mx-0.5 text-[1.05em]" dangerouslySetInnerHTML={{ __html: r.html }} />;
  return <span className="mx-0.5">{r.text}</span>;
}

function Ordering({ q, locked, was, onChange }: { q: Extract<Question, { type: 'ordering' }>; locked: boolean; was: string[] | null; onChange: QuestionInputProps['onChange'] }) {
  const [items, setItems] = useState(() => {
    const kept = (was ?? []).map((id) => q.items.find((i) => i.id === id)).filter((i) => !!i);
    if (kept.length === q.items.length) return kept;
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

function Matching({ q, locked, was, onChange }: { q: Extract<Question, { type: 'matching' }>; locked: boolean; was: string[] | null; onChange: QuestionInputProps['onChange'] }) {
  const rights = useMemo(() => seededShuffle(q.pairs.map((p) => p.right), q.id + 'r'), [q]);
  const [sel, setSel] = useState<string[]>(() => q.pairs.map((_, i) => was?.[i] ?? ''));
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
            {/* A lista do navegador não desenha fórmula: mostra a versão legível. */}
            {rights.map((r) => <option key={r} value={r}>{/[\\$]/.test(r) ? latexToReadable(r.replace(/\$/g, '')) : r}</option>)}
          </Select>
        </div>
      ))}
    </div>
  );
}

function FindError({ q, locked, was, onChange, onSubmit }: { q: Extract<Question, { type: 'find_error' }>; locked: boolean; was: number | null; onChange: QuestionInputProps['onChange']; onSubmit?: () => void }) {
  const [sel, setSel] = useState<number | null>(was);
  const pick = (i: number) => { setSel(i); onChange({ type: 'find_error', stepIndex: i }); };
  useChoiceKeys(!locked, q.steps.length, pick);
  useEnterToSubmit(!locked && sel !== null, onSubmit);
  return (
    <div>
      <div className="mb-2 text-[14px] font-medium text-ink-400">{t('Clique no passo que contém o erro.')}</div>
      {q.steps.map((s, i) => (
        <Choice key={i} kbd={String(i + 1)} selected={sel === i} locked={locked} onClick={() => pick(i)} mark={locked ? (q.wrongStepIndex === i ? 'right' : sel === i ? 'wrong' : undefined) : undefined}>
          <InlineMd>{s}</InlineMd>
        </Choice>
      ))}
    </div>
  );
}

function EssayInput({ locked, was, onChange }: { locked: boolean; was: string; onChange: QuestionInputProps['onChange'] }) {
  return <Textarea autoFocus disabled={locked} defaultValue={was} rows={6} placeholder={t('Escreva sua resposta com suas palavras…')} onChange={(e) => onChange(e.target.value.trim() ? { type: 'essay', text: e.target.value } : null)} />;
}
