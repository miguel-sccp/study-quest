import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { OcrImage, PdfJsLike, PdfPageLike } from '@sq/ingest';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const fontsUrl = new URL('vendor/pdf/standard_fonts/', document.baseURI).href;

/** pdfjs with offline standard fonts. */
export const pdfjsLib: PdfJsLike = {
  getDocument: (src) => pdfjs.getDocument({ ...src, standardFontDataUrl: fontsUrl }) as never,
};

/** Renders a PDF page to a canvas at ~300 dpi for OCR. */
export async function renderPdfPageForOcr(page: PdfPageLike): Promise<OcrImage> {
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(4, 2480 / Math.max(base.width, 1));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render!({ canvasContext: ctx, canvas, viewport }).promise;
  return canvas;
}
