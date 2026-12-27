import { useState } from 'react';
import { CheckCircle2, CircleAlert, Lightbulb, Play, Sparkles, SquareTerminal, X, XCircle } from 'lucide-react';
import { useAi, aiErrorText } from '../lib/ai';
import { CODE_LANGS, codeLang, makeExercise, reviewCode, runCode, type CodeLang, type ReviewVerdict, type RunResult } from '../lib/codeRunner';
import { Markdown } from './Markdown';
import { Button, cx } from './kit';
import { t, tk } from '../lib/i18n';

const VERDICT: Record<ReviewVerdict, { label: string; tone: string; icon: typeof CheckCircle2 }> = {
  certo: { label: tk('Certo!'), tone: 'text-brand-400', icon: CheckCircle2 },
  quase: { label: tk('Quase lá'), tone: 'text-xp-400', icon: CircleAlert },
  errado: { label: tk('Ainda não'), tone: 'text-danger-400', icon: XCircle },
};

/** Terminalzinho das lições de programação: o aluno escreve o código, roda e a IA corrige. */
export function CodeTerminal({ initialLang, lessonTitle, lessonText, onClose }: {
  initialLang: CodeLang; lessonTitle: string; lessonText: string; onClose?: () => void;
}) {
  const router = useAi();
  const [lang, setLang] = useState<CodeLang>(initialLang);
  const [code, setCode] = useState(codeLang(initialLang).starter);
  const [input, setInput] = useState('');
  const [showInput, setShowInput] = useState(false);
  const [exercise, setExercise] = useState('');
  const [result, setResult] = useState<RunResult | null>(null);
  const [review, setReview] = useState<{ verdict: ReviewVerdict; feedback: string } | null>(null);
  const [busy, setBusy] = useState<'run' | 'review' | 'exercise' | null>(null);
  const [error, setError] = useState('');
  const info = codeLang(lang);

  function changeLang(next: CodeLang) {
    // Troca o exemplo inicial só se o aluno ainda não escreveu nada próprio.
    if (!code.trim() || code === info.starter) setCode(codeLang(next).starter);
    setLang(next);
    setResult(null);
    setReview(null);
  }

  async function act(kind: 'run' | 'review' | 'exercise') {
    setBusy(kind);
    setError('');
    try {
      if (kind === 'exercise') {
        setExercise(await makeExercise(router, lang, lessonTitle, lessonText));
        setReview(null);
      } else if (kind === 'run') {
        setResult(await runCode(router, lang, code, input));
      } else {
        setReview(await reviewCode(router, { lang, exercise, code, input, result }));
      }
    } catch (e) {
      setError(aiErrorText(e));
    } finally {
      setBusy(null);
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    const el = e.currentTarget;
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      if (!busy) void act('run');
      return;
    }
    if (e.key !== 'Tab' || e.shiftKey) return;
    // Tab escreve 4 espaços em vez de sair do campo.
    e.preventDefault();
    const { selectionStart: a, selectionEnd: b } = el;
    const next = code.slice(0, a) + '    ' + code.slice(b);
    setCode(next);
    requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = a + 4; });
  }

  const V = review ? VERDICT[review.verdict] : null;

  return (
    <section aria-label={t('Terminalzinho')} className="mt-12 overflow-hidden rounded-2xl border border-ink-700 bg-ink-850">
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-700 px-4 py-3">
        <SquareTerminal className="size-4 text-brand-400" />
        <span className="inline-block text-[14px] font-semibold first-letter:uppercase">{t('terminalzinho')}</span>
        <select aria-label={t('Linguagem')} value={lang} onChange={(e) => changeLang(e.target.value as CodeLang)}
          className="ml-1 rounded-lg border border-ink-700 bg-ink-900 px-2 py-1 text-[13px] text-ink-100">
          {CODE_LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
        </select>
        <span className="flex-1" />
        <Button size="sm" variant="ghost" loading={busy === 'exercise'} disabled={!!busy} onClick={() => void act('exercise')}>
          <Lightbulb className="size-4" /> {exercise ? t('Outro exercício') : t('Me dá um exercício')}
        </Button>
        {onClose && <button aria-label={t('Fechar terminalzinho')} onClick={onClose} className="rounded-full p-1 text-ink-400 hover:bg-ink-800 hover:text-ink-100"><X className="size-4" /></button>}
      </div>

      {exercise && (
        <div className="border-b border-ink-700 px-5 py-4">
          <div className="text-[12px] font-semibold uppercase tracking-wide text-ink-400">{t('Exercício')}</div>
          <Markdown className="mt-1 text-[15px] leading-7">{exercise}</Markdown>
        </div>
      )}

      <textarea
        aria-label={t('Seu código')}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        onKeyDown={onKeyDown}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        rows={Math.min(22, Math.max(8, code.split('\n').length + 1))}
        className="block w-full resize-y bg-ink-900 px-4 py-3 font-mono text-[14px] leading-6 text-ink-100 outline-none"
      />

      {showInput && (
        <div className="border-t border-ink-700">
          <label className="block px-4 pt-2 text-[12px] text-ink-400" htmlFor="sq-code-input">{t('Entrada do programa (uma linha para cada leitura)')}</label>
          <textarea id="sq-code-input" value={input} onChange={(e) => setInput(e.target.value)} rows={3} spellCheck={false}
            className="block w-full resize-y bg-transparent px-4 py-2 font-mono text-[13px] text-ink-100 outline-none" />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-ink-700 px-4 py-3">
        <Button size="sm" loading={busy === 'run'} disabled={!!busy || !code.trim()} onClick={() => void act('run')}>
          <Play className="size-4" /> {t('Rodar')}
        </Button>
        <Button size="sm" variant="secondary" loading={busy === 'review'} disabled={!!busy || !code.trim()} onClick={() => void act('review')}>
          <Sparkles className="size-4" /> {t('Corrigir com IA')}
        </Button>
        <button onClick={() => setShowInput((x) => !x)} className="text-[13px] text-ink-400 hover:text-ink-100">
          {showInput ? t('Esconder entrada') : t('Adicionar entrada')}
        </button>
        <span className="flex-1" />
        <span className="text-[12px] text-ink-400">
          {info.runsHere ? t('Roda aqui no app, isolado') : t('Roda de verdade no servidor (Wandbox)')}
        </span>
      </div>

      {error && <div className="border-t border-ink-700 px-4 py-3 text-[14px] text-danger-400 whitespace-pre-wrap">{error}</div>}

      {result && (
        <div className="border-t border-ink-700 bg-black/40 px-4 py-3">
          <div className="mb-1 text-[12px] text-ink-400">{result.where === 'ia' ? t('Saída prevista pela IA (o servidor de execução não respondeu agora)') : result.where === 'servidor' ? t('Saída (rodou no servidor)') : t('Saída')}</div>
          <pre className="max-h-80 overflow-auto whitespace-pre-wrap font-mono text-[13px] leading-5 text-ink-100">{result.output || (result.error ? '' : t('(o programa não mostrou nada)'))}</pre>
          {result.error && <pre className="mt-1 whitespace-pre-wrap font-mono text-[13px] leading-5 text-danger-400">{result.error}</pre>}
        </div>
      )}

      {review && V && (
        <div className="border-t border-ink-700 px-5 py-4">
          <div className={cx('flex items-center gap-2 font-semibold', V.tone)}><V.icon className="size-4" /> {t(V.label)}</div>
          {review.feedback && <Markdown className="mt-2 text-[15px] leading-7">{review.feedback}</Markdown>}
        </div>
      )}
    </section>
  );
}
