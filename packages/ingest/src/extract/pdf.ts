import type { ExtractedLine, ExtractedPage, ExtractionResult, ExtractionWarning, OcrEngine, OcrImage } from '../types';
import { ImportError } from '../detect';
import { ocrLinesToExtracted } from './ocr';

/** Subset of the pdfjs-dist API used here (lets the app and tests inject their own build). */
export interface PdfJsLike {
  getDocument(src: { data: Uint8Array; isEvalSupported?: boolean; disableFontFace?: boolean; useSystemFonts?: boolean; stopAtErrors?: boolean }): {
    promise: Promise<PdfDocLike>;
    destroy(): Promise<void>;
  };
}
interface PdfDocLike {
  numPages: number;
  getMetadata(): Promise<{ info?: Record<string, unknown> }>;
  getPage(n: number): Promise<PdfPageLike>;
}
export interface PdfPageLike {
  getTextContent(): Promise<{ items: unknown[] }>;
  getViewport(o: { scale: number }): { width: number; height: number };
  render?(o: unknown): { promise: Promise<void> };
}
interface TextItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
  hasEOL?: boolean;
  fontName?: string;
}

export interface PdfOptions {
  ocr?: OcrEngine;
  /** Renders a page to an image for OCR (browser: canvas). */
  renderPage?: (page: PdfPageLike) => Promise<OcrImage>;
  /** Max pages to process (protects against huge files). */
  maxPages?: number;
  onProgress?: (done: number, total: number, stage: 'text' | 'ocr') => void;
}

const MIN_CHARS_PER_PAGE = 40;

export async function extractPdf(bytes: Uint8Array, fileName: string, pdfjs: PdfJsLike, opts: PdfOptions = {}): Promise<ExtractionResult> {
  let doc: PdfDocLike;
  // isEvalSupported=false: never evaluate code embedded in fonts/PDF functions.
  const task = pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, disableFontFace: true, useSystemFonts: false });
  try {
    doc = await task.promise;
  } catch (e) {
    await task.destroy().catch(() => undefined);
    const msg = String((e as Error)?.message ?? e);
    if (/password/i.test(msg)) throw new ImportError('encrypted', 'O PDF está protegido por senha.');
    throw new ImportError('corrupt', 'Não foi possível ler o PDF (arquivo corrompido ou inválido).');
  }
  const warnings: ExtractionWarning[] = [];
  const total = doc.numPages;
  const maxPages = opts.maxPages ?? 1500;
  if (total > maxPages) warnings.push({ code: 'truncated', message: `Apenas as primeiras ${maxPages} de ${total} páginas foram importadas.` });
  const count = Math.min(total, maxPages);

  let title = fileName.replace(/\.[^.]+$/, '');
  try {
    const meta = await doc.getMetadata();
    const t = meta.info?.Title;
    if (typeof t === 'string' && t.trim().length > 3 && !/^untitled|microsoft word|^documento\d*$/i.test(t.trim())) title = t.trim();
  } catch {
    /* metadata is optional */
  }

  const pages: ExtractedPage[] = [];
  const lines: ExtractedLine[] = [];
  const ocrQueue: { n: number; page: PdfPageLike }[] = [];

  for (let n = 1; n <= count; n++) {
    let page: PdfPageLike;
    try {
      page = await doc.getPage(n);
    } catch {
      warnings.push({ code: 'unreadable_page', message: `Não foi possível ler a página ${n}.`, page: n });
      pages.push({ page: n, text: '', confidence: 0, needsOcr: false });
      continue;
    }
    const content = await page.getTextContent();
    const pageLines = buildLines(content.items as TextItem[], n);
    const text = pageLines.map((l) => l.text).join('\n');
    const needsOcr = text.replace(/\s/g, '').length < MIN_CHARS_PER_PAGE;
    pages.push({ page: n, text, confidence: 1, needsOcr });
    lines.push(...pageLines);
    if (needsOcr) ocrQueue.push({ n, page });
    opts.onProgress?.(n, count, 'text');
  }

  if (ocrQueue.length) {
    if (opts.ocr && opts.renderPage) {
      let lowConf = 0;
      for (const [i, { n, page }] of ocrQueue.entries()) {
        try {
          const img = await opts.renderPage(page);
          const r = await opts.ocr.recognize(img);
          const ocrLines = ocrLinesToExtracted(r, n);
          const pg = pages[n - 1]!;
          pg.text = ocrLines.map((l) => l.text).join('\n');
          pg.confidence = r.confidence;
          pg.needsOcr = false;
          // Replace the (near-empty) native lines of this page.
          for (let k = lines.length - 1; k >= 0; k--) if (lines[k]!.page === n) lines.splice(k, 1);
          lines.push(...ocrLines);
          if (r.confidence < 0.7) {
            lowConf++;
            warnings.push({ code: 'ocr_low_confidence', message: `Página ${n}: texto reconhecido com baixa confiança; confira o conteúdo.`, page: n });
          }
        } catch {
          warnings.push({ code: 'unreadable_page', message: `Página ${n}: falha ao reconhecer o texto da imagem.`, page: n });
        }
        opts.onProgress?.(i + 1, ocrQueue.length, 'ocr');
      }
      lines.sort((a, b) => a.page - b.page);
      warnings.unshift({
        code: 'ocr_used',
        message: `${ocrQueue.length} página(s) eram imagens e tiveram o texto reconhecido por OCR${lowConf ? ` (${lowConf} com baixa confiança)` : ''}.`,
      });
    } else {
      warnings.push({
        code: 'low_text',
        message: `${ocrQueue.length} página(s) parecem ser imagens ou digitalizações sem texto selecionável.`,
      });
    }
  }

  await task.destroy().catch(() => undefined);
  return { kind: 'pdf', title, pageCount: total, pages, lines, warnings };
}

/** Groups PDF text items into visual lines (same baseline), ordered top→bottom, left→right. */
export function buildLines(items: TextItem[], page: number): ExtractedLine[] {
  const parts = items
    .filter((i) => typeof i.str === 'string' && Array.isArray(i.transform))
    .map((i) => ({
      str: i.str,
      x: i.transform[4]!,
      y: i.transform[5]!,
      size: Math.abs(i.transform[3]!) || i.height || 0,
      width: i.width,
      bold: /bold|black|heavy/i.test(i.fontName ?? ''),
    }))
    .filter((p) => p.str.length > 0);
  // Sort by y desc (PDF origin is bottom-left), then x.
  parts.sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: (typeof parts)[] = [];
  for (const p of parts) {
    const row = rows.at(-1);
    const tol = Math.max(2, p.size * 0.4);
    if (row && Math.abs(row[0]!.y - p.y) <= tol) row.push(p);
    else rows.push([p]);
  }
  const out: ExtractedLine[] = [];
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    let text = '';
    let lastEnd: number | null = null;
    for (const p of row) {
      if (lastEnd !== null && p.x - lastEnd > p.size * 0.15 && !text.endsWith(' ') && !p.str.startsWith(' ')) text += ' ';
      text += p.str;
      lastEnd = p.x + p.width;
    }
    text = text.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const sizes = row.filter((p) => p.str.trim()).map((p) => p.size);
    const fontSize = sizes.length ? Math.max(...sizes) : undefined;
    out.push({ text, page, fontSize: fontSize ? Math.round(fontSize * 10) / 10 : undefined, bold: row.every((p) => p.bold || !p.str.trim()) });
  }
  return out;
}
