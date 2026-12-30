import type { ExtractedLine, ExtractionResult, ExtractionWarning } from './types';

/**
 * Offline structure detection: turns extracted lines into units → lessons, finds definitions,
 * formulas and examples, and estimates difficulty and study time. It works without AI; when AI
 * is available the draft is refined (pedagogical order, prerequisites, importance) on top of it.
 */

export type ConceptKind = 'concept' | 'definition' | 'formula' | 'procedure' | 'fact';

export interface DraftConcept {
  name: string;
  definition: string;
  kind: ConceptKind;
  page: number;
  /** The literal sentence it was taken from. */
  excerpt: string;
}

export interface DraftLesson {
  key: string;
  title: string;
  /** Markdown body (paragraphs, lists). Never HTML. */
  text: string;
  pageFrom: number;
  pageTo: number;
  words: number;
  concepts: DraftConcept[];
  formulas: { text: string; page: number }[];
  examples: { text: string; page: number }[];
  /** The section is the material's own exercise list. */
  isExercises: boolean;
  difficulty: 1 | 2 | 3 | 4 | 5;
  estMinutes: number;
}

export interface DraftUnit {
  key: string;
  title: string;
  lessons: DraftLesson[];
  pageFrom: number;
  pageTo: number;
  difficulty: 1 | 2 | 3 | 4 | 5;
  importance: 1 | 2 | 3 | 4 | 5;
  estMinutes: number;
  prerequisiteKeys: string[];
}

export interface DraftStructure {
  title: string;
  units: DraftUnit[];
  warnings: ExtractionWarning[];
  stats: { words: number; pages: number; headings: number; definitions: number; formulas: number };
}

interface Heading {
  index: number;
  level: number;
  text: string;
}

const UNIT_WORD = /^(cap[ií]tulo|unidade|m[oó]dulo|parte|aula|tema|li[cç][aã]o|se[cç][aã]o|t[oó]pico|bloco)\s+([0-9]+|[ivxlcdm]+\b|[a-z]\b|(um|dois|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez)\b)/i;
const EXERCISE_HEADING = /^(\d+(\.\d+)*[.)]?\s*)?(exerc[ií]cios?|atividades?|quest[õo]es|lista de exerc|fixa[cç][aã]o|praticando|teste seus conhecimentos|para praticar)\b/i;
const MAX_LESSON_MINUTES = 35;
const WORDS_PER_MINUTE = 110;

export function buildDraftStructure(ex: ExtractionResult): DraftStructure {
  const warnings: ExtractionWarning[] = [...ex.warnings];
  const lines = removeNoise(ex.lines, ex.pageCount, ex.kind === 'pdf' || ex.kind === 'image');
  const headings = detectHeadings(lines);

  const levels = [...new Set(headings.map((h) => h.level))].sort((a, b) => a - b);
  // Unit level: the highest level that yields at least 2 sections (or the only one available).
  let unitLevel = levels.find((lv) => headings.filter((h) => h.level === lv).length >= 2) ?? levels[0];
  if (unitLevel !== undefined && headings.filter((h) => h.level === unitLevel).length > 40) {
    // Too many "units": probably the lesson level; use a higher one if it exists.
    const higher = levels.filter((lv) => lv < unitLevel!);
    if (higher.length) unitLevel = higher.at(-1);
  }
  const lessonLevel = unitLevel === undefined ? undefined : levels.find((lv) => lv > unitLevel!);

  const units: DraftUnit[] = [];
  if (unitLevel === undefined || !headings.some((h) => h.level === unitLevel)) {
    warnings.push({
      code: 'ambiguous_structure',
      message: 'Não foram encontrados títulos claros no material; o conteúdo foi dividido por tamanho. Revise e renomeie as unidades.',
    });
    units.push(...chunkWithoutHeadings(lines, cleanTitle(ex.title), ex.kind === 'pdf' || ex.kind === 'pptx' || ex.kind === 'image'));
  } else {
    const unitHeads = headings.filter((h) => h.level === unitLevel);
    // Text before the first unit heading (preface/intro) becomes an introduction unit if substantial.
    const pre = lines.slice(0, unitHeads[0]!.index);
    if (wordCount(pre) > 150) units.push(makeUnit('Introdução', pre, [], lessonLevel));
    unitHeads.forEach((h, i) => {
      const end = unitHeads[i + 1]?.index ?? lines.length;
      const body = lines.slice(h.index + 1, end);
      const subHeads = lessonLevel === undefined ? [] : headings.filter((x) => x.level === lessonLevel && x.index > h.index && x.index < end);
      units.push(makeUnit(h.text, body, subHeads.map((s) => ({ ...s, index: s.index - h.index - 1 })), lessonLevel));
    });
  }

  // Drop empty units/lessons and number keys.
  const cleaned = units
    .map((u) => ({ ...u, lessons: u.lessons.filter((l) => l.words > 0 || l.formulas.length) }))
    .filter((u) => u.lessons.length);
  cleaned.forEach((u, ui) => {
    u.key = `u${ui + 1}`;
    u.lessons.forEach((l, li) => (l.key = `u${ui + 1}l${li + 1}`));
  });
  assignImportance(cleaned);

  const all = cleaned.flatMap((u) => u.lessons);
  if (cleaned.length === 1 && all.length === 1 && all[0]!.words > 2000)
    warnings.push({ code: 'ambiguous_structure', message: 'O material foi reconhecido como um único bloco. Considere dividir em unidades na revisão.' });

  return {
    title: cleanTitle(ex.title),
    units: cleaned,
    warnings,
    stats: {
      words: all.reduce((s, l) => s + l.words, 0),
      pages: ex.pageCount,
      headings: headings.length,
      definitions: all.reduce((s, l) => s + l.concepts.filter((c) => c.kind === 'definition').length, 0),
      formulas: all.reduce((s, l) => s + l.formulas.length, 0),
    },
  };
}

// ── Cleaning ─────────────────────────────────────────────────────────────────

export function removeNoise(lines: ExtractedLine[], pageCount: number, paged = true): ExtractedLine[] {
  const isPageNumber = (t: string) =>
    /^[-–—\s]*\d{1,4}[-–—\s]*$/.test(t) || /^(p[áa]g(ina)?\.?|page)\s*\d+(\s*(de|of|\/)\s*\d+)?$/i.test(t) || /^\d+\s*\/\s*\d+$/.test(t);
  // Repeated headers/footers: same text (digits masked) on many pages, at the top or bottom.
  const byPage = new Map<number, ExtractedLine[]>();
  for (const l of lines) byPage.set(l.page, [...(byPage.get(l.page) ?? []), l]);
  const edgeCount = new Map<string, Set<number>>();
  for (const [page, ls] of byPage) {
    const edges = [...ls.slice(0, 2), ...ls.slice(-2)];
    for (const l of edges) {
      const k = l.text.toLowerCase().replace(/\d+/g, '#').trim();
      if (k.length < 3) continue;
      edgeCount.set(k, (edgeCount.get(k) ?? new Set()).add(page));
    }
  }
  const pages = Math.max(pageCount, byPage.size);
  // Running headers appear once per page; text repeated many times inside pages is content.
  const perPage = new Map<string, number>();
  for (const l of lines) {
    const k = l.text.toLowerCase().replace(/\d+/g, '#').trim();
    perPage.set(k, (perPage.get(k) ?? 0) + 1);
  }
  const repeated = new Set(
    [...edgeCount]
      .filter(([k, ps]) => paged && k.length <= 100 && ps.size >= 3 && ps.size >= pages * 0.3 && (perPage.get(k) ?? 0) <= ps.size * 1.5)
      .map(([k]) => k),
  );
  return lines.filter((l) => {
    const t = l.text.trim();
    if (!t || isPageNumber(t)) return false;
    if (repeated.has(t.toLowerCase().replace(/\d+/g, '#').trim()) && !l.headingLevel) return false;
    return true;
  });
}

// ── Headings ─────────────────────────────────────────────────────────────────

export function detectHeadings(lines: ExtractedLine[]): Heading[] {
  const sizes = lines.filter((l) => l.fontSize && l.text.length > 20).map((l) => ({ s: l.fontSize!, w: l.text.length }));
  const body = weightedMedian(sizes);
  const out: Heading[] = [];
  lines.forEach((l, index) => {
    const t = l.text.trim();
    if (l.headingLevel) {
      out.push({ index, level: l.headingLevel, text: t });
      return;
    }
    if (t.length > 110 || t.length < 2 || !/\p{L}/u.test(t)) return;
    if (isFormula(t)) return;
    if (/[,;]$/.test(t)) return;
    const big = body && l.fontSize ? l.fontSize / body : 1;
    const endsSentence = /[.!?:]$/.test(t) && !/^\d+(\.\d+)*[.)]?\s/.test(t);
    const words = t.split(/\s+/).length;

    if (UNIT_WORD.test(t) && words <= 14) {
      out.push({ index, level: 1, text: t });
      return;
    }
    if (EXERCISE_HEADING.test(t) && words <= 8 && !/\?$/.test(t)) {
      out.push({ index, level: big >= 1.15 || l.bold ? 2 : 3, text: t });
      return;
    }
    const num = t.match(/^(\d+(?:\.\d+)*)[.)]?\s+(\S.*)$/);
    if (num && words <= 12 && !/[?]$/.test(t) && !/[.]$/.test(t)) {
      const depth = num[1]!.split('.').length;
      // Numbered short lines in larger/bold font are headings; plain numbered lines are list items.
      if (big >= 1.1 || l.bold || (depth >= 2 && words <= 8) || (!l.fontSize && words <= 7 && !l.listItem) || startsSection(lines, index)) {
        out.push({ index, level: depth, text: t });
        return;
      }
    }
    if (endsSentence) return;
    if (big >= 1.45 && words <= 14) out.push({ index, level: 1, text: t });
    else if (big >= 1.15 && words <= 14) out.push({ index, level: 2, text: t });
    else if (isAllCaps(t) && words <= 10 && t.length >= 4) out.push({ index, level: 2, text: titleCase(t) });
    else if (l.bold && words <= 10 && !l.listItem && t.length >= 4) out.push({ index, level: 3, text: t });
  });
  // Merge a numbering-only line with the title on the next line ("CAPÍTULO 2" + "Funções").
  for (let i = 0; i < out.length - 1; i++) {
    const a = out[i]!;
    const b = out[i + 1]!;
    if (b.index === a.index + 1 && /^(cap[ií]tulo|unidade|m[oó]dulo|parte|aula|tema)\s+\S+$/i.test(a.text) && b.level >= a.level) {
      a.text = `${a.text} — ${b.text}`;
      out.splice(i + 1, 1);
    }
  }
  return out;
}

/**
 * "1. Fotossíntese" em arquivo de texto (ou PDF com tudo do mesmo tamanho) é título quando logo depois
 * vem um parágrafo. Item de lista é seguido de outro item, de linha curta ou da continuação da frase;
 * e dentro de uma lista de exercícios o número é da questão, não de um título.
 */
function startsSection(lines: ExtractedLine[], index: number): boolean {
  const title = lines[index]!.text.trim();
  if (/[.!?:;,]$/.test(title) || title.split(/\s+/).length > 9) return false;
  const next = lines[index + 1];
  if (!next || next.listItem || next.headingLevel || next.text.trim().length < 40 || !/^["“(]?[\p{Lu}]/u.test(next.text.trim())) return false;
  if (/^\d+[.)]\s/.test(lines[index - 1]?.text.trim() ?? '')) return false; // último item de uma lista
  for (let i = index - 1; i >= 0; i--) {
    const t = lines[i]!.text.trim();
    if (EXERCISE_HEADING.test(t) && t.split(/\s+/).length <= 8) return false;
    if (lines[i]!.headingLevel) break;
  }
  return true;
}

// ── Units & lessons ──────────────────────────────────────────────────────────

function makeUnit(title: string, body: ExtractedLine[], subHeads: Heading[], lessonLevel: number | undefined): DraftUnit {
  const lessons: DraftLesson[] = [];
  if (subHeads.length) {
    const pre = body.slice(0, subHeads[0]!.index);
    if (wordCount(pre) > 40) lessons.push(...splitLong(makeLesson('Introdução', pre)));
    subHeads.forEach((h, i) => {
      const end = subHeads[i + 1]?.index ?? body.length;
      lessons.push(...splitLong(makeLesson(h.text, body.slice(h.index + 1, end))));
    });
  } else {
    lessons.push(...splitLong(makeLesson(stripNumbering(title), body)));
  }
  void lessonLevel;
  const pages = body.map((l) => l.page);
  const study = lessons.filter((l) => !l.isExercises);
  const difficulty = study.length
    ? (Math.round(study.reduce((s, l) => s + l.difficulty * l.words, 0) / Math.max(1, study.reduce((s, l) => s + l.words, 0))) as DraftUnit['difficulty'])
    : 3;
  return {
    key: '',
    title: stripNumbering(title),
    lessons,
    pageFrom: pages.length ? Math.min(...pages) : 1,
    pageTo: pages.length ? Math.max(...pages) : 1,
    difficulty: clamp5(difficulty || 3),
    importance: 3,
    estMinutes: lessons.reduce((s, l) => s + l.estMinutes, 0),
    prerequisiteKeys: [],
  };
}

function makeLesson(title: string, body: ExtractedLine[]): DraftLesson {
  const text = toMarkdown(body);
  const plain = body.map((l) => l.text).join(' ');
  const words = countWords(plain);
  const concepts = findDefinitions(body);
  const formulas = body.filter((l) => isFormula(l.text)).map((l) => ({ text: l.text, page: l.page }));
  const examples = findExamples(body);
  const isExercises = EXERCISE_HEADING.test(title.trim());
  const difficulty = estimateDifficulty(plain, formulas.length, words);
  const est =
    words / WORDS_PER_MINUTE +
    formulas.length * 2 +
    concepts.length * 1 +
    examples.length * 1.5 +
    (isExercises ? (body.filter((l) => /^\d+[.)]\s/.test(l.text)).length || 3) * 2.5 : 0);
  const pages = body.map((l) => l.page);
  return {
    key: '',
    title: stripNumbering(title) || 'Conteúdo',
    text,
    pageFrom: pages.length ? Math.min(...pages) : 1,
    pageTo: pages.length ? Math.max(...pages) : 1,
    words,
    concepts,
    formulas,
    examples,
    isExercises,
    difficulty,
    estMinutes: Math.max(5, Math.round(est / 5) * 5),
  };
}

/** Splits lessons that would take too long into parts at paragraph boundaries. */
function splitLong(lesson: DraftLesson): DraftLesson[] {
  if (lesson.estMinutes <= MAX_LESSON_MINUTES || lesson.isExercises) return [lesson];
  const parts = Math.ceil(lesson.estMinutes / (MAX_LESSON_MINUTES * 0.8));
  const paragraphs = lesson.text.split(/\n\n+/);
  const target = Math.ceil(lesson.words / parts);
  const chunks: string[][] = [[]];
  let acc = 0;
  for (const p of paragraphs) {
    const w = countWords(p);
    if (acc + w > target && chunks.at(-1)!.length && chunks.length < parts) {
      chunks.push([]);
      acc = 0;
    }
    chunks.at(-1)!.push(p);
    acc += w;
  }
  if (chunks.length === 1) return [lesson];
  return chunks.map((c, i) => {
    const text = c.join('\n\n');
    const words = countWords(text);
    const share = words / Math.max(1, lesson.words);
    const inPart = <T extends { excerpt?: string; text?: string }>(x: T) => text.includes((x.excerpt ?? x.text ?? '').slice(0, 40));
    return {
      ...lesson,
      title: `${lesson.title} (parte ${i + 1})`,
      text,
      words,
      concepts: lesson.concepts.filter(inPart),
      formulas: lesson.formulas.filter(inPart),
      examples: lesson.examples.filter(inPart),
      estMinutes: Math.max(5, Math.round((lesson.estMinutes * share) / 5) * 5),
    };
  });
}

/** `paged`: o arquivo tem páginas de verdade; texto corrido tem partes. Um bloco só leva o nome do material. */
function chunkWithoutHeadings(lines: ExtractedLine[], title: string, paged: boolean): DraftUnit[] {
  const units: DraftUnit[] = [];
  const target = 1500; // words per unit
  let cur: ExtractedLine[] = [];
  let words = 0;
  const flush = () => {
    if (!cur.length) return;
    const first = cur[0]!.page;
    const last = cur.at(-1)!.page;
    units.push(makeUnit(!paged ? `Parte ${units.length + 1}` : first === last ? `Página ${first}` : `Páginas ${first}–${last}`, cur, [], undefined));
    cur = [];
    words = 0;
  };
  for (const l of lines) {
    cur.push(l);
    words += countWords(l.text);
    if (words >= target && /[.!?:]$/.test(l.text)) flush();
  }
  flush();
  if (units.length === 1) {
    units[0]!.title = title;
    if (units[0]!.lessons.length === 1) units[0]!.lessons[0]!.title = title;
  }
  return units;
}

/** Importance heuristic: content share + density of definitions/formulas (AI refines it). */
function assignImportance(units: DraftUnit[]) {
  if (!units.length) return;
  const weight = units.map((u) =>
    u.lessons.reduce((s, l) => s + (l.isExercises ? 0 : l.words) + 40 * l.concepts.length + 30 * l.formulas.length, 0),
  );
  const mean = weight.reduce((a, b) => a + b, 0) / units.length || 1;
  units.forEach((u, i) => {
    const r = weight[i]! / mean;
    u.importance = r > 1.6 ? 5 : r > 1.15 ? 4 : r > 0.7 ? 3 : 2;
    if (/^introdu[cç][aã]o|^apresenta[cç][aã]o|^pref[aá]cio|^sum[aá]rio|^refer[eê]ncias|^bibliografia|^anexo/i.test(u.title))
      u.importance = Math.min(u.importance, 2) as DraftUnit['importance'];
  });
}

// ── Content features ─────────────────────────────────────────────────────────

const DEF_VERBS =
  '(?:é|são|consiste em|consistem em|corresponde a|correspondem a|refere-se a|referem-se a|define-se como|é definid[oa] como|são definid[oa]s como|pode ser definid[oa] como|significa|representa|caracteriza-se por|chama-se|denomina-se|é chamad[oa] de|é conhecid[oa] como)';
const DEF_RE = new RegExp(
  `^((?:[OA]s?\\s+|[Uu]ma?\\s+)?[\\p{Lu}][\\p{L}\\p{N}\\s()\\-/]{1,60}?)\\s*(?:\\([^)]{1,40}\\))?\\s+${DEF_VERBS}\\s+(.{12,320}?[.;])(?:\\s|$)`,
  'u',
);
const CALLED_RE = /^(?:(.{10,200}?)[,]?\s+)?(?:chama-se|denomina-se|dá-se o nome de)\s+([\p{L}\s-]{2,50}?)\s*(?:a|ao|à|o)?\s*(.{0,200})[.]/iu;
const GLOSSARY_RE = /^([\p{Lu}][\p{L}\s-]{1,40}):\s+(.{15,300})$/u;

export function findDefinitions(lines: ExtractedLine[]): DraftConcept[] {
  const out: DraftConcept[] = [];
  const seen = new Set<string>();
  const sentences = toSentences(lines);
  for (const { text, page } of sentences) {
    let name: string | undefined;
    let definition: string | undefined;
    const m = text.match(DEF_RE);
    if (m) {
      name = m[1]!.replace(/^(os|as|o|a|um|uma)\s+/i, '').trim();
      const verb = text.slice(m[1]!.length).trim().match(new RegExp('^(?:\\([^)]{1,40}\\)\\s*)?' + DEF_VERBS, 'u'))?.[0] ?? '';
      definition = `${verb} ${m[2]!}`.trim();
    } else {
      const g = text.match(GLOSSARY_RE);
      if (g && g[1]!.split(/\s+/).length <= 5) {
        name = g[1]!.trim();
        definition = g[2]!.trim();
      }
    }
    if (!name || !definition) continue;
    const nWords = name.split(/\s+/).length;
    // Reject pronoun / generic subjects ("Isso é", "Este processo é", "Ele é").
    if (nWords > 6 || /^(isso|isto|este|esta|esse|essa|ele|ela|eles|elas|que|qual|onde|quando|como|nosso|nossa|seu|sua|há|aqui|neste|nesta|o que|exemplo|todos?|todas?|muitos?|muitas?|alguns|algumas|cada|nenhum|nenhuma|vários|várias|outros?|outras?|nota|observação|obs|atenção|dica|importante|lembre)\b/i.test(name)) continue;
    // "são formados por", "é composto de" describe, they do not define.
    if (/^(é|são)\s+\p{L}+(ad|id)[oa]s?\s+(por|de|em|com)\b/iu.test(definition)) continue;
    if (/^\d/.test(name)) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name, definition: definition.replace(/[;]$/, '.'), kind: 'definition', page, excerpt: text });
  }
  void CALLED_RE;
  return out;
}

export function isFormula(t: string): boolean {
  const s = t.trim();
  if (s.length > 140 || s.length < 3) return false;
  const hasEq = /[=≈≠≤≥<>]/.test(s);
  const mathy = (s.match(/[+\-*/^²³√∑∫πΔθλμ±×÷·]|\b(sen|cos|tg|log|ln|lim)\b/g) ?? []).length;
  const letters = (s.match(/\p{L}{4,}/gu) ?? []).length; // long words → prose
  if (hasEq && mathy >= 1 && letters <= 3) return true;
  if (hasEq && /^[\p{L}\s]{1,12}=/u.test(s) && letters <= 4) return true;
  return false;
}

function findExamples(lines: ExtractedLine[]): { text: string; page: number }[] {
  const out: { text: string; page: number }[] = [];
  lines.forEach((l, i) => {
    if (/^(exemplos?|ex\.|exemplo resolvido|exerc[ií]cio resolvido)\b/i.test(l.text)) {
      const more = lines.slice(i + 1, i + 6).map((x) => x.text);
      out.push({ text: [l.text, ...more].join(' ').slice(0, 600), page: l.page });
    }
  });
  return out;
}

function estimateDifficulty(text: string, formulas: number, words: number): 1 | 2 | 3 | 4 | 5 {
  if (!words) return formulas ? 3 : 2;
  const sentences = text.split(/[.!?]+\s/).filter((s) => s.trim().length > 3);
  const avgSentence = words / Math.max(1, sentences.length);
  const longWords = (text.match(/\p{L}{11,}/gu) ?? []).length / words;
  const formulaDensity = (formulas * 1000) / Math.max(words, 50);
  let score = 1;
  score += Math.min(1.5, Math.max(0, (avgSentence - 12) / 12));
  score += Math.min(1.2, longWords * 10);
  score += Math.min(1.8, formulaDensity / 6);
  return clamp5(Math.round(score));
}

// ── Text helpers ─────────────────────────────────────────────────────────────

/** Re-flows PDF lines into paragraphs and list items (markdown). */
export function toMarkdown(lines: ExtractedLine[]): string {
  const blocks: string[] = [];
  let para = '';
  const flush = () => {
    if (para.trim()) blocks.push(para.trim());
    para = '';
  };
  for (const l of lines) {
    const t = escapeMd(l.text);
    if (l.headingLevel || (l.bold && l.text.length < 80 && !/[.:]$/.test(l.text))) {
      flush();
      blocks.push(`**${t}**`);
      continue;
    }
    const bullet = t.match(/^([•▪◦●○■□\-–*]|\d+[.)]|[a-z][.)])\s+(.*)$/);
    if (l.listItem || bullet) {
      flush();
      const marker = bullet?.[1] && /^\d+[.)]$|^[a-z][.)]$/.test(bullet[1]) ? `${bullet[1].replace(')', '.')}` : '-';
      blocks.push(`${marker === '-' ? '-' : marker} ${bullet ? bullet[2] : t}`);
      continue;
    }
    if (isFormula(l.text)) {
      flush();
      blocks.push('`' + l.text.replace(/`/g, "'") + '`');
      continue;
    }
    if (para && para.endsWith('-') && /^\p{Ll}/u.test(t)) para = para.slice(0, -1) + t; // hyphenation
    else para += (para ? ' ' : '') + t;
    if (/[.!?:]$/.test(t) && para.length > 300) flush();
  }
  flush();
  // Consecutive list items stay together; other blocks are separated by blank lines.
  let out = '';
  blocks.forEach((b, i) => {
    const isList = /^(-|\d+\.|[a-z]\.)\s/.test(b);
    const prevList = i > 0 && /^(-|\d+\.|[a-z]\.)\s/.test(blocks[i - 1]!);
    out += i === 0 ? b : (isList && prevList ? '\n' : '\n\n') + b;
  });
  return out;
}

function escapeMd(s: string): string {
  // Keep text literal: neutralize HTML and markdown link/image syntax coming from documents.
  return s.replace(/</g, '‹').replace(/>/g, '›').replace(/!\[/g, '! [').replace(/\]\(/g, '] (');
}

function toSentences(lines: ExtractedLine[]): { text: string; page: number }[] {
  const out: { text: string; page: number }[] = [];
  let buf = '';
  let page = lines[0]?.page ?? 1;
  for (const l of lines) {
    if (l.headingLevel || l.listItem) {
      if (buf) out.push({ text: buf.trim(), page });
      buf = '';
      if (l.listItem) out.push({ text: l.text.replace(/^([•\-–*]|\d+[.)])\s+/, ''), page: l.page });
      continue;
    }
    if (!buf) page = l.page;
    buf += (buf ? ' ' : '') + l.text;
    const parts = buf.split(/(?<=[.;!?])\s+(?=[\p{Lu}"“])/u);
    if (parts.length > 1) {
      while (parts.length > 1) out.push({ text: parts.shift()!.trim(), page });
      page = l.page;
    }
    buf = parts[0] ?? '';
  }
  if (buf.trim()) out.push({ text: buf.trim(), page });
  return out;
}

function wordCount(lines: ExtractedLine[]): number {
  return lines.reduce((s, l) => s + countWords(l.text), 0);
}
export function countWords(s: string): number {
  return (s.match(/[\p{L}\p{N}]+/gu) ?? []).length;
}
function weightedMedian(xs: { s: number; w: number }[]): number | undefined {
  if (!xs.length) return undefined;
  const sorted = [...xs].sort((a, b) => a.s - b.s);
  const total = sorted.reduce((a, b) => a + b.w, 0);
  let acc = 0;
  for (const x of sorted) {
    acc += x.w;
    if (acc >= total / 2) return x.s;
  }
  return sorted.at(-1)!.s;
}
function isAllCaps(t: string): boolean {
  const letters = t.replace(/[^\p{L}]/gu, '');
  return letters.length >= 4 && letters === letters.toLocaleUpperCase('pt-BR') && letters !== letters.toLocaleLowerCase('pt-BR');
}
function titleCase(t: string): string {
  const small = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'a', 'o', 'as', 'os', 'para', 'por', 'com', 'na', 'no']);
  return t
    .toLocaleLowerCase('pt-BR')
    .split(/\s+/)
    .map((w, i) => (i > 0 && small.has(w) ? w : w.charAt(0).toLocaleUpperCase('pt-BR') + w.slice(1)))
    .join(' ');
}
function stripNumbering(t: string): string {
  return t.replace(/^\d+(\.\d+)*[.)]?\s+/, '').trim();
}
function cleanTitle(t: string): string {
  return t.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Material importado';
}
function clamp5(x: number): 1 | 2 | 3 | 4 | 5 {
  return Math.min(5, Math.max(1, Math.round(x) || 1)) as 1 | 2 | 3 | 4 | 5;
}
