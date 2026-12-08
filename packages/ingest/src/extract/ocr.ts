import type { ExtractedLine, ExtractionResult, OcrEngine } from '../types';

export function ocrLinesToExtracted(
  r: { text: string; confidence: number; lines?: { text: string; confidence: number; height?: number }[] },
  page: number,
): ExtractedLine[] {
  const raw = r.lines?.length ? r.lines : r.text.split(/\r?\n/).map((t) => ({ text: t, confidence: r.confidence, height: undefined }));
  return raw
    .map((l) => ({ text: l.text.replace(/\s+/g, ' ').trim(), page, fontSize: l.height }))
    .filter((l) => l.text.length > 0);
}

/** Extracts text from a photo / scanned image file. */
export async function extractImage(bytes: Uint8Array, fileName: string, ocr: OcrEngine | undefined): Promise<ExtractionResult> {
  const title = fileName.replace(/\.[^.]+$/, '');
  if (!ocr)
    return {
      kind: 'image', title, pageCount: 1, lines: [],
      pages: [{ page: 1, text: '', confidence: 0, needsOcr: true }],
      warnings: [{ code: 'low_text', message: 'A imagem precisa de OCR para extrair o texto, mas o OCR não está disponível.' }],
    };
  const r = await ocr.recognize(bytes);
  const lines = ocrLinesToExtracted(r, 1);
  const warnings: ExtractionResult['warnings'] = [{ code: 'ocr_used', message: 'Texto reconhecido por OCR a partir da imagem.' }];
  if (r.confidence < 0.7) warnings.push({ code: 'ocr_low_confidence', message: 'Reconhecimento com baixa confiança; confira o texto extraído.', page: 1 });
  return {
    kind: 'image', title, pageCount: 1, lines, warnings,
    pages: [{ page: 1, text: lines.map((l) => l.text).join('\n'), confidence: r.confidence, needsOcr: false }],
  };
}
