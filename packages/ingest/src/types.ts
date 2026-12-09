export interface ExtractedLine {
  text: string;
  /** 1-based page / slide / section number. */
  page: number;
  /** Font size in points when known (PDF). */
  fontSize?: number;
  bold?: boolean;
  /** Explicit heading level from the source format (DOCX/MD/PPTX), 1 = top. */
  headingLevel?: number;
  /** List item / bullet. */
  listItem?: boolean;
}

export interface ExtractedPage {
  page: number;
  text: string;
  /** 0..1: 1 for native text, OCR confidence otherwise. */
  confidence: number;
  /** The page has (almost) no extractable text — likely an image/scan. */
  needsOcr: boolean;
}

export interface ExtractionWarning {
  code: 'low_text' | 'ocr_used' | 'ocr_low_confidence' | 'unreadable_page' | 'unsupported_element' | 'ambiguous_structure' | 'truncated';
  message: string;
  page?: number;
}

export interface ExtractionResult {
  kind: FileKind;
  title: string;
  pageCount: number;
  pages: ExtractedPage[];
  lines: ExtractedLine[];
  warnings: ExtractionWarning[];
}

export type FileKind = 'pdf' | 'docx' | 'pptx' | 'text' | 'markdown' | 'image';

/** OCR engine abstraction (tesseract.js in the app; can be absent in tests). */
export interface OcrEngine {
  recognize(image: OcrImage): Promise<{ text: string; confidence: number; lines?: { text: string; confidence: number; height?: number }[] }>;
}
/** Anything the OCR engine accepts: encoded image bytes or a canvas. */
export type OcrImage = Uint8Array | Blob | HTMLCanvasElement | OffscreenCanvas;
