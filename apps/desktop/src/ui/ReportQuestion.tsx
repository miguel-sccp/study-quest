import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Flag, RefreshCw } from 'lucide-react';
import { aiErrorText, useAi } from '../lib/ai';
import {
  HoldGesture,
  REPORT_CHIPS,
  REPORT_HOLD_MS,
  REPORT_REASON_MAX,
  buildReportPayload,
  canReplace,
  checkReportedQuestion,
  composeReason,
  type ReportSource,
  type ReportTarget,
  type ReportVerdict,
} from '../lib/questionReport';
import { sendQuestionReport } from '../lib/questionReportCloud';
import { Button, Modal, Spinner, Textarea, cx, useToast } from './kit';
import { t, useLang } from '../lib/i18n';

/**
 * "Reportar questão": só dispara depois de segurar 5 segundos (enche de vermelho enquanto segura;
 * soltar antes cancela). Funciona com mouse, toque e teclado (segurar Espaço ou Enter).
 */
export function HoldToReportButton({ onComplete, className }: { onComplete: () => void; className?: string }) {
  const gesture = useRef(new HoldGesture(REPORT_HOLD_MS));
  const raf = useRef<number | null>(null);
  const [progress, setProgress] = useState(0);
  const [left, setLeft] = useState(Math.ceil(REPORT_HOLD_MS / 1000));
  const [hint, setHint] = useState(false);
  const done = useRef(onComplete);
  done.current = onComplete;

  const stopLoop = () => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
  };
  const loop = () => {
    const now = performance.now();
    const g = gesture.current.tick(now);
    setProgress(g.progress);
    setLeft(gesture.current.secondsLeft(now));
    if (g.done) {
      stopLoop();
      setProgress(0);
      done.current();
      return;
    }
    if (gesture.current.holding) raf.current = requestAnimationFrame(loop);
  };
  const start = () => {
    if (gesture.current.holding) return;
    setHint(false);
    gesture.current.start(performance.now());
    stopLoop();
    raf.current = requestAnimationFrame(loop);
  };
  const cancel = () => {
    const wasEarly = gesture.current.holding;
    gesture.current.cancel();
    stopLoop();
    setProgress(0);
    setLeft(Math.ceil(REPORT_HOLD_MS / 1000));
    if (wasEarly) setHint(true);
  };
  useEffect(() => () => stopLoop(), []);

  useLang();
  const holding = progress > 0;
  return (
    <span className={cx('inline-flex flex-col items-end gap-1', className)}>
      <button
        type="button"
        aria-label={t('Reportar questão. Segure por 5 segundos.')}
        aria-describedby={hint ? 'sq-report-hint' : undefined}
        className="sq-hold relative inline-flex items-center gap-1.5 overflow-hidden whitespace-nowrap rounded-full border border-ink-700 px-3 py-1 text-xs font-medium text-ink-400 hover:border-danger-500/60 hover:text-danger-400 focus-visible:outline-2 focus-visible:outline-danger-400"
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          start();
        }}
        onPointerUp={cancel}
        onPointerCancel={cancel}
        onLostPointerCapture={() => gesture.current.holding && cancel()}
        onKeyDown={(e) => {
          if (e.key !== ' ' && e.key !== 'Enter') return;
          e.preventDefault();
          if (!e.repeat) start();
        }}
        onKeyUp={(e) => {
          if (e.key !== ' ' && e.key !== 'Enter') return;
          e.preventDefault();
          cancel();
        }}
        onBlur={() => gesture.current.holding && cancel()}
        onClick={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span aria-hidden className="absolute inset-y-0 left-0 bg-danger-500/35" style={{ width: `${progress * 100}%` }} />
        <Flag className={cx('relative size-3.5', holding && 'text-danger-400')} />
        <span className="relative" aria-live="polite">{holding ? t('Segure… {n}', { n: left }) : t('Reportar questão')}</span>
      </button>
      {hint && <span id="sq-report-hint" className="text-[11px] text-ink-400">{t('Segure o botão por 5 segundos para reportar.')}</span>}
    </span>
  );
}

type Phase = { step: 'form' } | { step: 'checking' } | { step: 'done'; tone: 'replaced' | 'ok' | 'kept' | 'error'; text: string };

/**
 * Botão + janela do motivo. Com motivo, a IA revisa e, se a questão tiver problema, troca por outra
 * (onReplaced guarda e mostra a nova). Sem motivo, a questão fica como está e o aviso vai só para o servidor.
 */
export function ReportQuestionButton({ target, source, onReplaced, className }: {
  target: ReportTarget;
  source: ReportSource;
  /** Guarda e mostra a questão nova. Sem isto, a questão não é trocada. */
  onReplaced?: (replacement: ReportTarget) => Promise<void> | void;
  className?: string;
}) {
  useLang();
  const router = useAi();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [chips, setChips] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<Phase>({ step: 'form' });
  const reason = composeReason(chips, text);
  const replaceable = canReplace(target) && !!onReplaced;

  const reset = () => {
    setChips([]);
    setText('');
    setPhase({ step: 'form' });
  };
  const close = () => {
    if (phase.step === 'checking') return;
    setOpen(false);
    reset();
  };

  async function send() {
    if (!reason) {
      void sendQuestionReport(buildReportPayload({ target, reason: '', source }));
      setOpen(false);
      reset();
      toast(t('Questão reportada. Da próxima vez, conte o motivo para a IA revisar na hora.'));
      return;
    }
    setPhase({ step: 'checking' });
    let verdict: ReportVerdict;
    try {
      // Sem onde guardar a questão nova (ou questão oficial/do professor), a IA só julga.
      verdict = await checkReportedQuestion(router, target, reason, replaceable);
    } catch (e) {
      void sendQuestionReport(buildReportPayload({ target, reason, source, aiFailed: true }));
      setPhase({ step: 'done', tone: 'error', text: t('A IA não conseguiu revisar agora; a questão continua aqui. Tente de novo mais tarde.') + '\n' + aiErrorText(e) });
      return;
    }
    let replaced = false;
    if (verdict.problem && verdict.replacement && onReplaced) {
      try {
        await onReplaced(verdict.replacement);
        replaced = true;
      } catch {
        replaced = false;
      }
    }
    void sendQuestionReport(buildReportPayload({ target, reason, source, verdict, replaced }));
    if (replaced) {
      setPhase({ step: 'done', tone: 'replaced', text: [t('Você tinha razão!'), verdict.message, t('Troquei por uma questão nova.')].filter(Boolean).join(' ') });
    } else if (verdict.problem) {
      const why = canReplace(target) ? t('Não deu para trocar agora. Obrigado pelo aviso!') : t('Como é uma questão oficial ou do professor, ela não foi trocada. Obrigado pelo aviso!');
      setPhase({ step: 'done', tone: 'kept', text: t('A IA concordou: {mensagem}', { mensagem: verdict.message || t('há um problema nesta questão.') }) + ' ' + why });
    } else {
      setPhase({ step: 'done', tone: 'ok', text: `${t('A IA revisou e a questão parece certa.')} ${verdict.message}`.trim() });
    }
  }

  const toggleChip = (c: string) => setChips((xs) => (xs.includes(c) ? xs.filter((x) => x !== c) : [...xs, c]));

  return (
    <>
      <HoldToReportButton className={className} onComplete={() => { reset(); setOpen(true); }} />
      <Modal
        open={open}
        onClose={close}
        title={t('Reportar questão')}
        footer={
          phase.step === 'done' ? (
            <Button onClick={close} autoFocus>{t('Entendi')}</Button>
          ) : (
            <>
              <Button variant="ghost" onClick={close} disabled={phase.step === 'checking'}>{t('Cancelar')}</Button>
              <Button variant={reason ? 'danger' : 'secondary'} loading={phase.step === 'checking'} onClick={() => void send()}>
                {reason ? t('Enviar para a IA revisar') : t('Enviar sem motivo')}
              </Button>
            </>
          )
        }
      >
        {phase.step === 'form' && (
          <div className="space-y-3">
            <p className="text-sm text-ink-300">{t('O que tem de errado? Com o motivo, a IA revisa na hora e troca a questão se tiver problema.')}</p>
            <div className="flex flex-wrap gap-2">
              {REPORT_CHIPS.map((c) => (
                <button key={c} type="button" aria-pressed={chips.includes(c)} onClick={() => toggleChip(c)}
                  className={cx('rounded-full border px-3 py-1 text-xs font-medium', chips.includes(c) ? 'border-danger-400 bg-danger-500/15 text-danger-400' : 'border-ink-600 text-ink-300 hover:border-ink-500')}>
                  {t(c)}
                </button>
              ))}
            </div>
            <Textarea aria-label={t('Motivo')} rows={3} maxLength={REPORT_REASON_MAX} placeholder={t('Conte com suas palavras (opcional)')} value={text} onChange={(e) => setText(e.target.value)} />
            {!reason && <p className="text-xs text-ink-400">{t('Sem motivo, a questão continua aqui e o aviso só fica guardado.')}</p>}
          </div>
        )}
        {phase.step === 'checking' && (
          <div className="flex items-center gap-3 py-4 text-sm text-ink-300"><Spinner /> {t('A IA está revisando a questão…')}</div>
        )}
        {phase.step === 'done' && (
          <div className={cx('flex items-start gap-3 whitespace-pre-line text-sm', phase.tone === 'error' ? 'text-danger-400' : 'text-ink-200')}>
            {phase.tone === 'replaced' ? <RefreshCw className="mt-0.5 size-5 shrink-0 text-brand-400" /> : phase.tone === 'error' ? <Flag className="mt-0.5 size-5 shrink-0" /> : <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-brand-400" />}
            <span>{phase.text}</span>
          </div>
        )}
      </Modal>
    </>
  );
}
