import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/contrib/mhchem';
import { tidyMath } from '@sq/core';

/** Tem fórmula escrita em LaTeX ($...$, \(...\), \[...\], \frac etc.)? */
export const hasMath = (s: string) => /\$|\\\(|\\\[|\\[a-zA-Z]+/.test(s);

/**
 * Texto de uma linha (título de lição, de etapa, de trilha) com as fórmulas desenhadas.
 * Sem fórmula, devolve o texto puro (rápido e sem mudar nada). Dentro de <h2>, <div> ou de um link.
 */
export function MathText({ children }: { children: string }) {
  if (!children || !hasMath(children)) return <>{children}</>;
  const md = tidyMath(children).replace(/\n*\$\$\n?([\s\S]*?)\n?\$\$\n*/g, ' $$$1$ ').trim();
  return (
    <span className="sq-math-text">
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: 'ignore', trust: false }]]}
        skipHtml
        disallowedElements={['a', 'img', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'pre', 'table']}
        unwrapDisallowed
        components={{ p: ({ children: c }) => <>{c}</> }}
      >
        {md}
      </ReactMarkdown>
    </span>
  );
}
