import { useEffect, useRef, type HTMLAttributes } from 'react';
import { cx } from './kit';

const EDITABLE = 'input, textarea, select, [contenteditable="true"]';
const inEditable = (n: EventTarget | null) => n instanceof Element && !!n.closest(EDITABLE);

/** Bloqueia copiar o texto que está dentro de `el` (seleção, Ctrl+C, recortar, menu do botão direito, arrastar). */
export function guardNoCopy(el: HTMLElement): () => void {
  const block = (e: Event) => {
    if (inEditable(e.target)) return;
    e.preventDefault();
  };
  const clip = (e: ClipboardEvent) => {
    if (inEditable(document.activeElement)) return;
    const sel = document.getSelection();
    // Também quando a seleção começou fora e passa por cima da questão.
    const touches = el.contains(e.target as Node) || (!!sel && sel.rangeCount > 0 && sel.containsNode(el, true));
    if (!touches) return;
    e.preventDefault();
    e.clipboardData?.setData('text/plain', '');
  };
  el.addEventListener('contextmenu', block);
  el.addEventListener('dragstart', block);
  el.addEventListener('selectstart', block);
  document.addEventListener('copy', clip);
  document.addEventListener('cut', clip);
  return () => {
    el.removeEventListener('contextmenu', block);
    el.removeEventListener('dragstart', block);
    el.removeEventListener('selectstart', block);
    document.removeEventListener('copy', clip);
    document.removeEventListener('cut', clip);
  };
}

/**
 * Área de questão que o aluno não consegue copiar (em todas as plataformas). Os campos onde ele digita
 * a resposta continuam selecionáveis. Usa eventos nativos (não os do React): só vale para o que está
 * de fato dentro da área na página.
 */
export function NoCopy({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (ref.current ? guardNoCopy(ref.current) : undefined), []);
  return <div ref={ref} className={cx('sq-no-copy', className)} {...rest}>{children}</div>;
}
