import type { ExtractedLine, ExtractionResult } from '../types';
import { decodeText } from '../detect';

const SECTION_CHARS = 3500;

/** Plain text and Markdown notes. Markdown headings (#, ##) become explicit headings. */
export function extractText(bytes: Uint8Array, fileName: string, markdown: boolean): ExtractionResult {
  const raw = decodeText(bytes).replace(/\r\n?/g, '\n');
  const lines: ExtractedLine[] = [];
  let page = 1;
  let chars = 0;
  let inCode = false;
  // Very long lines (text without line breaks) are split at sentence boundaries.
  const rawLines = raw.split('\n').flatMap((l) => (l.length > 1200 ? (l.match(/[^.!?]+[.!?]+["”]?\s*|[^.!?]+$/g) ?? [l]) : [l]));
  for (const rawLine of rawLines) {
    if (markdown && /^\s*```/.test(rawLine)) {
      inCode = !inCode;
      continue;
    }
    let text = rawLine.trim();
    if (!text) continue;
    let headingLevel: number | undefined;
    let listItem: boolean | undefined;
    if (markdown && !inCode) {
      const h = text.match(/^(#{1,6})\s+(.*)$/);
      if (h) {
        headingLevel = h[1]!.length;
        text = h[2]!.replace(/#+\s*$/, '').trim();
      } else if (/^([-*+]|\d+[.)])\s+/.test(text)) listItem = true;
      text = text.replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1');
    } else if (/^([-*•]|\d+[.)])\s+/.test(text) && text.length < 200) listItem = true;
    if (headingLevel && headingLevel <= 2 && chars > 800) {
      page++;
      chars = 0;
    }
    lines.push({ text, page, headingLevel, listItem });
    chars += text.length;
    if (chars > SECTION_CHARS) {
      page++;
      chars = 0;
    }
  }
  const count = Math.max(1, page);
  const pages = Array.from({ length: count }, (_, i) => ({
    page: i + 1,
    text: lines.filter((l) => l.page === i + 1).map((l) => l.text).join('\n'),
    confidence: 1,
    needsOcr: false,
  }));
  const warnings: ExtractionResult['warnings'] = lines.length ? [] : [{ code: 'low_text', message: 'O arquivo não contém texto.' }];
  return { kind: markdown ? 'markdown' : 'text', title: fileName.replace(/\.[^.]+$/, ''), pageCount: count, pages, lines, warnings };
}
