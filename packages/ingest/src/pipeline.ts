import { detectKind } from './detect';
import { extractDocx, extractPptx } from './extract/office';
import { extractImage } from './extract/ocr';
import { extractPdf, type PdfJsLike, type PdfOptions } from './extract/pdf';
import { extractText } from './extract/text';
import type { ExtractionResult, OcrEngine } from './types';

export interface ImportOptions {
  pdfjs: PdfJsLike;
  ocr?: OcrEngine;
  renderPdfPage?: PdfOptions['renderPage'];
  onProgress?: PdfOptions['onProgress'];
}

/** Validates and extracts any supported file. Throws `ImportError` with a user-facing message. */
export async function importFile(fileName: string, bytes: Uint8Array, opts: ImportOptions): Promise<ExtractionResult> {
  const kind = detectKind(fileName, bytes);
  switch (kind) {
    case 'pdf':
      return extractPdf(bytes, fileName, opts.pdfjs, { ocr: opts.ocr, renderPage: opts.renderPdfPage, onProgress: opts.onProgress });
    case 'docx':
      return extractDocx(bytes, fileName);
    case 'pptx':
      return extractPptx(bytes, fileName);
    case 'text':
      return extractText(bytes, fileName, false);
    case 'markdown':
      return extractText(bytes, fileName, true);
    case 'image':
      return extractImage(bytes, fileName, opts.ocr);
  }
}
