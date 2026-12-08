import { createWorker, type Worker } from 'tesseract.js';
import type { OcrEngine } from '@sq/ingest';

/**
 * Offline OCR (Tesseract, Portuguese). Engine and language data ship with the app
 * (public/vendor/ocr) — no document is sent anywhere.
 */
let worker: Promise<Worker> | null = null;

function base(path: string) {
  return new URL(path, document.baseURI).href;
}

function getWorker(): Promise<Worker> {
  worker ??= createWorker('por', 1, {
    workerPath: base('vendor/ocr/worker.min.js'),
    corePath: base('vendor/ocr/core/'),
    langPath: base('vendor/ocr/lang'),
    gzip: true,
    workerBlobURL: false,
  });
  return worker;
}

export const ocrEngine: OcrEngine = {
  async recognize(image) {
    const w = await getWorker();
    const { data } = await w.recognize(image as never, {}, { blocks: true, text: true });
    const lines =
      data.blocks?.flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l) => ({ text: l.text, confidence: l.confidence / 100, height: l.bbox.y1 - l.bbox.y0 })))) ?? [];
    return { text: data.text, confidence: (data.confidence ?? 0) / 100, lines };
  },
};

export async function terminateOcr() {
  if (worker) (await worker).terminate();
  worker = null;
}
