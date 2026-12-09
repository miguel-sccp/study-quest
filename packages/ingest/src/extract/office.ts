import JSZip from 'jszip';
import type { ExtractedLine, ExtractedPage, ExtractionResult, ExtractionWarning } from '../types';
import { ImportError } from '../detect';
import { decodeEntities, tags, type Tag } from './xml';

const MAX_XML_BYTES = 60 * 1024 * 1024;
/** DOCX has no fixed pages; text is grouped into "sections" of about this many characters. */
const DOCX_SECTION_CHARS = 3500;

async function openZip(bytes: Uint8Array): Promise<JSZip> {
  try {
    return await JSZip.loadAsync(bytes);
  } catch {
    throw new ImportError('corrupt', 'Não foi possível abrir o arquivo (corrompido ou inválido).');
  }
}

async function readXml(zip: JSZip, path: string): Promise<string | null> {
  const f = zip.file(path);
  if (!f) return null;
  const data = await f.async('uint8array');
  if (data.length > MAX_XML_BYTES) throw new ImportError('too_large', 'O documento é grande demais para ser processado.');
  return new TextDecoder('utf-8').decode(data);
}

// ── DOCX ─────────────────────────────────────────────────────────────────────

export async function extractDocx(bytes: Uint8Array, fileName: string): Promise<ExtractionResult> {
  const zip = await openZip(bytes);
  const xml = await readXml(zip, 'word/document.xml');
  if (!xml) throw new ImportError('corrupt', 'Documento Word inválido (document.xml ausente).');
  const stylesXml = (await readXml(zip, 'word/styles.xml')) ?? '';
  const headingStyles = parseHeadingStyles(stylesXml);
  const warnings: ExtractionWarning[] = [];
  let title = fileName.replace(/\.[^.]+$/, '');
  const core = await readXml(zip, 'docProps/core.xml');
  const t = core?.match(/<dc:title>([^<]*)<\/dc:title>/)?.[1];
  if (t && decodeEntities(t).trim().length > 3) title = decodeEntities(t).trim();

  const lines: ExtractedLine[] = [];
  let page = 1;
  let chars = 0;
  let images = 0;
  let equations = 0;
  // Walk paragraphs.
  const paraRe = /<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g;
  for (const m of xml.matchAll(paraRe)) {
    const p = m[0];
    if (/<w:br [^>]*w:type="page"|<w:lastRenderedPageBreak/.test(p) && chars > 0) {
      page++;
      chars = 0;
    }
    if (/<w:drawing|<w:pict/.test(p)) images++;
    let text = '';
    for (const tag of tags(p)) {
      if (tag.name === 'w:t' && tag.text !== undefined) text += decodeEntities(tag.text);
      else if (tag.name === 'm:t' && tag.text !== undefined) text += decodeEntities(tag.text);
      else if (tag.name === 'w:tab') text += ' ';
      else if (tag.name === 'w:br' && !tag.attrs['w:type']) text += ' ';
    }
    if (/<m:oMath/.test(p)) equations++;
    text = text.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const styleId = p.match(/<w:pStyle w:val="([^"]+)"/)?.[1];
    const outline = p.match(/<w:outlineLvl w:val="(\d)"/)?.[1];
    let headingLevel = styleId ? headingStyles.get(styleId) : undefined;
    if (headingLevel === undefined && outline !== undefined) headingLevel = Number(outline) + 1;
    if (styleId && /^(title|t[ií]tulo)$/i.test(styleId)) headingLevel = 1;
    const listItem = /<w:numPr>/.test(p) || undefined;
    const bold = /<w:b\/>|<w:b w:val="(1|true)"/.test(p) && text.length < 120;
    lines.push({ text, page, headingLevel, listItem, bold: bold || undefined });
    chars += text.length;
    if (chars > DOCX_SECTION_CHARS && !headingLevel) {
      page++;
      chars = 0;
    }
  }
  if (images) warnings.push({ code: 'unsupported_element', message: `${images} imagem(ns) do documento não foram analisadas (apenas o texto é extraído).` });
  if (equations) warnings.push({ code: 'unsupported_element', message: `${equations} equação(ões) do Word foram extraídas como texto simples; confira a formatação.` });
  return finish('docx', title, lines, warnings);
}

/** Maps style ids to heading levels using names like "heading 1" / "Título 1". */
function parseHeadingStyles(xml: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of xml.matchAll(/<w:style [^>]*w:styleId="([^"]+)"[^>]*>([\s\S]*?)<\/w:style>/g)) {
    const id = m[1]!;
    const name = m[2]!.match(/<w:name w:val="([^"]+)"/)?.[1] ?? '';
    const lvl = (name + ' ' + id).match(/(?:heading|t[ií]tulo|cabe[cç]alho)\s*(\d)/i)?.[1];
    if (lvl) out.set(id, Number(lvl));
    const outline = m[2]!.match(/<w:outlineLvl w:val="(\d)"/)?.[1];
    if (!lvl && outline !== undefined) out.set(id, Number(outline) + 1);
  }
  for (let i = 1; i <= 6; i++) {
    if (!out.has(`Heading${i}`)) out.set(`Heading${i}`, i);
    if (!out.has(`Ttulo${i}`)) out.set(`Ttulo${i}`, i);
  }
  return out;
}

// ── PPTX ─────────────────────────────────────────────────────────────────────

export async function extractPptx(bytes: Uint8Array, fileName: string): Promise<ExtractionResult> {
  const zip = await openZip(bytes);
  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
    .sort((a, b) => Number(a.match(/(\d+)\.xml$/)![1]) - Number(b.match(/(\d+)\.xml$/)![1]));
  if (!slidePaths.length) throw new ImportError('corrupt', 'Apresentação sem slides ou inválida.');
  const lines: ExtractedLine[] = [];
  const warnings: ExtractionWarning[] = [];
  let images = 0;
  for (const [i, path] of slidePaths.entries()) {
    const page = i + 1;
    const xml = (await readXml(zip, path)) ?? '';
    images += (xml.match(/<p:pic>/g) ?? []).length;
    for (const sp of xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)) {
      const shape = sp[0];
      const ph = shape.match(/<p:ph(?: [^>]*)?\/?>/)?.[0] ?? '';
      const isCenterTitle = /type="ctrTitle"/.test(ph);
      const isTitle = isCenterTitle || /type="title"/.test(ph);
      const isSubtitle = /type="subTitle"/.test(ph);
      for (const para of shape.matchAll(/<a:p>[\s\S]*?<\/a:p>/g)) {
        let text = '';
        for (const tag of tags(para[0])) {
          if (tag.name === 'a:t' && tag.text !== undefined) text += decodeEntities(tag.text);
          else if (tag.name === 'a:br') text += ' ';
        }
        text = text.replace(/\s+/g, ' ').trim();
        if (!text) continue;
        const lvl = Number(para[0].match(/<a:pPr [^>]*lvl="(\d)"/)?.[1] ?? 0);
        // Title slides (and titles like "Capítulo 2") open units; regular slide titles open lessons.
        const unitTitle = isCenterTitle || (isTitle && /^(cap[ií]tulo|unidade|m[oó]dulo|parte|aula|tema)\s+\S+/i.test(text));
        if (isSubtitle && lines.at(-1)?.headingLevel === 1 && lines.at(-1)?.page === page) continue; // decorative subtitle
        lines.push({
          text,
          page,
          headingLevel: unitTitle ? 1 : isTitle ? 2 : isSubtitle ? 3 : undefined,
          listItem: !isTitle && !isSubtitle && lvl >= 0 ? true : undefined,
        });
      }
    }
    // Speaker notes often carry the teacher's explanation.
    const rels = await readXml(zip, path.replace('slides/', 'slides/_rels/') + '.rels');
    const notesTarget = rels?.match(/Target="\.\.\/notesSlides\/(notesSlide\d+\.xml)"/)?.[1];
    if (notesTarget) {
      const notes = (await readXml(zip, `ppt/notesSlides/${notesTarget}`)) ?? '';
      for (const sp of notes.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)) {
        if (!/type="body"/.test(sp[0])) continue;
        for (const para of sp[0].matchAll(/<a:p>[\s\S]*?<\/a:p>/g)) {
          const text = [...tags(para[0])].filter((t: Tag) => t.name === 'a:t').map((t) => decodeEntities(t.text ?? '')).join('').replace(/\s+/g, ' ').trim();
          if (text) lines.push({ text: `Nota do professor: ${text}`, page });
        }
      }
    }
  }
  if (images) warnings.push({ code: 'unsupported_element', message: `${images} imagem(ns) dos slides não foram analisadas (apenas o texto é extraído).` });
  return finish('pptx', fileName.replace(/\.[^.]+$/, ''), lines, warnings, slidePaths.length);
}

function finish(kind: 'docx' | 'pptx', title: string, lines: ExtractedLine[], warnings: ExtractionWarning[], pageCount?: number): ExtractionResult {
  const count = pageCount ?? Math.max(1, ...lines.map((l) => l.page));
  const pages: ExtractedPage[] = [];
  for (let p = 1; p <= count; p++) {
    const text = lines.filter((l) => l.page === p).map((l) => l.text).join('\n');
    pages.push({ page: p, text, confidence: 1, needsOcr: false });
  }
  if (!lines.length) warnings.push({ code: 'low_text', message: 'Nenhum texto foi encontrado no arquivo.' });
  return { kind, title, pageCount: count, pages, lines, warnings };
}
