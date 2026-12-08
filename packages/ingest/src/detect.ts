import type { FileKind } from './types';

export const MAX_FILE_BYTES = 150 * 1024 * 1024;

export class ImportError extends Error {
  constructor(
    readonly code: 'too_large' | 'empty' | 'unsupported' | 'corrupt' | 'encrypted' | 'mismatch',
    message: string,
  ) {
    super(message);
    this.name = 'ImportError';
  }
}

const EXT: Record<string, FileKind> = {
  pdf: 'pdf',
  docx: 'docx',
  pptx: 'pptx',
  txt: 'text',
  md: 'markdown',
  markdown: 'markdown',
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  webp: 'image',
  bmp: 'image',
};

export const ACCEPTED_EXTENSIONS = Object.keys(EXT).map((e) => '.' + e);

/**
 * Detects the file type from its *content* (magic bytes), cross-checked with the extension.
 * Imported files are only ever parsed as data — never executed or rendered as HTML.
 */
export function detectKind(fileName: string, bytes: Uint8Array): FileKind {
  if (bytes.length === 0) throw new ImportError('empty', 'O arquivo está vazio.');
  if (bytes.length > MAX_FILE_BYTES) throw new ImportError('too_large', 'O arquivo é maior que 150 MB.');
  const ext = fileName.toLowerCase().split('.').pop() ?? '';
  const byExt = EXT[ext];
  const head = Array.from(bytes.subarray(0, 8));
  const starts = (sig: number[]) => sig.every((b, i) => head[i] === b);

  if (starts([0x25, 0x50, 0x44, 0x46])) return 'pdf'; // %PDF
  if (starts([0x50, 0x4b, 0x03, 0x04])) {
    // ZIP container: Office Open XML.
    if (byExt === 'docx' || byExt === 'pptx') return byExt;
    throw new ImportError('unsupported', 'Arquivo compactado não suportado. Use PDF, DOCX, PPTX, TXT, MD ou imagens.');
  }
  if (starts([0x89, 0x50, 0x4e, 0x47]) || starts([0xff, 0xd8, 0xff]) || (starts([0x52, 0x49, 0x46, 0x46]) && bytes[8] === 0x57) || starts([0x42, 0x4d]))
    return 'image';
  if (starts([0x4d, 0x5a]) || starts([0x7f, 0x45, 0x4c, 0x46]))
    throw new ImportError('unsupported', 'Arquivos executáveis não podem ser importados.');
  if (starts([0xd0, 0xcf, 0x11, 0xe0]))
    throw new ImportError('unsupported', 'Formato antigo do Office (.doc/.ppt). Salve como .docx/.pptx ou PDF e importe novamente.');

  if (byExt === 'text' || byExt === 'markdown') {
    if (!looksLikeText(bytes)) throw new ImportError('mismatch', 'O conteúdo não parece ser texto.');
    return byExt;
  }
  if (byExt)
    throw new ImportError('mismatch', `O conteúdo do arquivo não corresponde à extensão .${ext}.`);
  if (looksLikeText(bytes)) return 'text';
  throw new ImportError('unsupported', 'Formato de arquivo não suportado.');
}

function looksLikeText(bytes: Uint8Array): boolean {
  const sample = bytes.subarray(0, 4096);
  let control = 0;
  for (const b of sample) if (b === 0) return false; else if (b < 9 || (b > 13 && b < 32)) control++;
  return control / Math.max(1, sample.length) < 0.02;
}

export function decodeText(bytes: Uint8Array): string {
  // UTF-8 first; fall back to Windows-1252 (common for old .txt files in pt-BR).
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', bytes as unknown as ArrayBuffer);
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}
