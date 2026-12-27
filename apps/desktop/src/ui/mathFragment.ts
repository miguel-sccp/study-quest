import katex from 'katex';
import 'katex/contrib/mhchem';
import { latexToReadable } from '@sq/core';

/** Pedaço de fórmula pronto para a tela: HTML do KaTeX ou, se não der para desenhar, texto legível. */
export type RenderedMath = { html: string } | { text: string };

/**
 * Desenha um pedaço de fórmula (ex.: "\pi :" ou "\rightarrow", entre duas lacunas) com KaTeX.
 * Se o pedaço estiver quebrado (ex.: "\frac{" cortado pela lacuna), devolve texto legível em vez de
 * mostrar o código. KaTeX com trust: false, então o HTML é seguro.
 */
export function renderMathFragment(tex: string): RenderedMath {
  try {
    return { html: katex.renderToString(tex, { displayMode: false, throwOnError: true, strict: 'ignore', trust: false }) };
  } catch {
    return { text: latexToReadable(tex) };
  }
}
