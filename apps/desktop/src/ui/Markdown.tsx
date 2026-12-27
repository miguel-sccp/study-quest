import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/contrib/mhchem';
import { tidyMath } from '@sq/core';
import { cx } from './kit';
import { t } from '../lib/i18n';

/**
 * Safe markdown + math renderer. Raw HTML is never rendered (react-markdown escapes it),
 * links never navigate the app and images from documents are not loaded.
 */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cx('prose-sq', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: 'ignore', trust: false }]]}
        skipHtml
        components={{
          a: ({ children }) => <span className="text-info-400 underline decoration-dotted">{children}</span>,
          img: ({ alt }) => <span className="text-ink-400">{alt ? t('[imagem: {alt}]', { alt }) : t('[imagem]')}</span>,
        }}
      >
        {tidyMath(children)}
      </ReactMarkdown>
    </div>
  );
}

/** Inline variant (no paragraph margins) for question options and short texts. */
export function InlineMd({ children, inherit, className }: { children: string; inherit?: boolean; className?: string }) {
  return <Markdown className={cx('[&_p]:my-0', inherit ? '[color:inherit] [font-size:inherit] [line-height:inherit]' : 'leading-6', className)}>{children}</Markdown>;
}
