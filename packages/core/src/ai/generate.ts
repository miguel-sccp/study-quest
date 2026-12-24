import { blankTemplateToMarkdown, latexToReadable, normalizeBlankTemplate, repairLatexEscapes, tidyMath } from './mathText';
import type { Answer, Concept, ID, Lesson, LessonSection, Level5, Question, SourceRef } from '../domain/types';
import { grade, expectedAnswerText } from '../engine/grading';
import { normalizeText } from '../engine/text';
import { newId } from '../util/id';
import type { AiRequest } from './types';

// ── Lesson generation ────────────────────────────────────────────────────────

export interface LessonGenContext {
  /** Track the lesson belongs to (new concepts are saved under it). */
  trackId: ID;
  trackTitle: string;
  unitTitle: string;
  lesson: Lesson;
  /** Material text for this lesson, with page markers ("[p. 3]"). */
  sourceText: string;
  materialId: ID | null;
  /** Pages the lesson covers (references outside this range are dropped). */
  pages: number[];
  /** Concepts already known for the unit (reused by name instead of duplicated). */
  existingConcepts: Concept[];
  level?: 'beginner' | 'basic' | 'intermediate' | 'advanced' | 'expert';
  /** Trilha montada a partir de matéria e tema, sem material: a IA ensina com o próprio conhecimento. */
  topic?: { subject: string; goal: string; focus?: string };
}

const SECTION_KINDS = ['intro', 'explanation', 'example', 'analogy', 'curiosity', 'tip', 'common_mistake', 'summary', 'formula', 'worked_example', 'check'] as const;
const CONCEPT_KINDS = ['concept', 'definition', 'formula', 'procedure', 'fact'] as const;
const QUESTION_TYPES = ['multiple_choice', 'true_false', 'fill_blank', 'short_answer', 'numeric', 'ordering', 'matching', 'find_error', 'essay'] as const;

/** Material text sent to the AI is capped; the lesson already corresponds to a few pages. */
export const MAX_SOURCE_CHARS = 14_000;
/** Models on the student's own computer write a few tokens per second: ask for a shorter lesson. */
export const MAX_SOURCE_CHARS_LOCAL = 8_000;

export function buildLessonRequest(ctx: LessonGenContext, opts: { compact?: boolean; retryProblems?: string[] } = {}): AiRequest {
  const compact = !!opts.compact;
  const level = { beginner: 'iniciante', basic: 'com noções básicas', intermediate: 'intermediário', advanced: 'avançado', expert: 'super avançado (já domina o básico; quer questões difíceis, de vestibulares concorridos)' }[ctx.level ?? 'basic'];
  const system = [
    'Você é um professor que prepara lições curtas, claras, corretas e interativas em português do Brasil para um estudante ' + level + '.',
    'A lição é mostrada em passos, um de cada vez: cada seção é um passo curto (no máximo 3 parágrafos curtos), com uma ideia só. Fale direto com o estudante, com exemplos concretos.',
    'Depois de cada ideia importante, coloque uma seção "check" (pergunta rápida) para o estudante conferir se entendeu antes de seguir.',
    ...(ctx.topic
      ? [
          'Toda fórmula importante do tema vira uma seção "formula": a fórmula em LaTeX, o significado de cada símbolo e quando usar. Depois dela, um "worked_example" que aplica a fórmula passo a passo, com números.',
          'Não há material do estudante: ensine com conteúdo correto e consolidado, como nos bons livros didáticos (BNCC, ENEM e vestibulares quando fizer sentido). Fique no objetivo da lição.',
          'Nunca invente dados, datas, nomes ou números de que não tenha certeza. Confira cada conta antes de escrever. Não use "external" nem "page".',
        ]
      : [
          'Toda fórmula do material vira uma seção "formula": a fórmula em LaTeX, o significado de cada símbolo e quando usar. Depois dela, um "worked_example" que aplica a fórmula passo a passo, com números.',
          'Use SOMENTE as informações do MATERIAL fornecido. Se acrescentar algo que não está no material (exemplo do cotidiano, curiosidade, analogia), marque a seção com "external": true.',
          'Nunca invente dados, datas, fórmulas ou números que não estejam no material. Se o material for insuficiente para algo, não gere esse item.',
          'Se o MATERIAL estiver ilegível, cortado ou com pouco texto, NÃO devolva uma lição vazia: ensine o assunto do título da lição com conteúdo correto de livro didático e marque essas seções com "external": true.',
        ]),
    'QUALIDADE OBRIGATÓRIA: cada "explanation" tem de 60 a 180 palavras, explica o porquê (não só o quê) e traz um exemplo concreto. A "intro" diz em 1 ou 2 frases o que será aprendido e para que serve. O "summary" lista em tópicos as 3 a 5 ideias principais.',
    'Proibido: seções vazias, texto genérico ("neste tópico vamos ver..." sem explicar nada), repetir a mesma frase em seções diferentes, copiar o enunciado deste pedido, usar "..." ou textos de exemplo como "markdown" ou "texto".',
    'Toda questão deve poder ser respondida com o que a lição ensinou. Confira cada conta e cada resposta correta antes de responder.',
    'Escreva em Markdown simples, sem HTML e sem links. Use $...$ para matemática (LaTeX) e $$...$$ para uma conta em linha própria; nunca ponha contas em bloco de código nem entre crases.',
    'A seção "formula" é só para fórmulas de matemática e ciências. Comando de terminal, código ou sintaxe de programação (ex.: javac Arquivo.java) nunca vai em "formula": mostre numa "explanation" ou "example" com bloco de código Markdown (```).',
    'Responda apenas com um objeto JSON válido, sem texto antes ou depois.',
  ].join('\n');
  const user = `TRILHA: ${ctx.trackTitle}
UNIDADE: ${ctx.unitTitle}
LIÇÃO: ${ctx.lesson.title}
${ctx.topic
    ? `MATÉRIA: ${ctx.topic.subject}
OBJETIVO DA LIÇÃO: ${ctx.topic.goal || ctx.lesson.title}${ctx.topic.focus ? `\nFOCO DO ESTUDANTE: ${ctx.topic.focus}` : ''}
(Sem material do estudante: explique o tema do zero.)`
    : `
MATERIAL (marcadores [p. N] indicam a página):
"""
${ctx.sourceText.slice(0, compact ? MAX_SOURCE_CHARS_LOCAL : MAX_SOURCE_CHARS)}
"""`}

Gere um JSON com este formato:
{
  "sections": [ { "kind": "intro|explanation|example|analogy|curiosity|tip|common_mistake|summary|formula|worked_example|check", "title": "...", "body": "markdown", "external": false, "page": 3, ...campos do tipo } ],
  "concepts": [ { "name": "termo", "definition": "definição curta segundo o material", "kind": "concept|definition|formula|procedure|fact", "page": 3 } ],
  "questions": [ { "type": "...", "concept": "nome de um conceito acima", "variant": "rótulo da ideia avaliada", "difficulty": 1-5, "prompt": "enunciado", "context": "texto de apoio (opcional)", "explanation": "por que a resposta é essa (raciocínio)", "hints": ["dica 1", "dica 2"], "page": 3, ...campos do tipo } ]
}

Campos extras das seções:
- formula: "formula": "LaTeX sem $ (ex.: v = \\frac{\\Delta s}{\\Delta t})", "variables": [{"symbol": "v", "meaning": "velocidade média, em m/s"}], "body": "quando e por que usar"
- worked_example: "body": "enunciado do problema", "steps": ["passo 1 com a conta", "passo 2", "resposta final"] (2 a 6 passos)
- check: "check": {"prompt": "pergunta curta", "options": ["...", "...", "..."], "correct": índice a partir de 0, "explanation": "por que"}, "body": "" (pode ficar vazio)

${compact
    ? `Seções: 1 intro, 1 ou 2 explanation, 1 check, formula se o material tiver fórmula, 1 worked_example ou example; termine com summary. Seja direto.
Questões: de 4 a 6, variando os tipos (prefira multiple_choice, true_false e fill_blank).`
    : `Seções: 1 intro; 1 a 3 explanation, cada uma seguida de 1 check; formula para cada fórmula do material, seguida de worked_example; 1 ou 2 example; se fizer sentido analogy, curiosity, tip (memorização), common_mistake; termine com summary.
Questões: de 6 a 10, variando os tipos. Para cada conceito importante, crie 2 questões que avaliem a mesma ideia de formas diferentes (mesmo "variant").`}
Campos por tipo:
- multiple_choice: "options": ["...", "..."] (3 a 5), "correct": [índice a partir de 0], "optionFeedback": ["por que cada opção está certa/errada"]
- true_false: "answer": true|false
- fill_blank: "template": "texto com {{0}} no lugar da lacuna", "blanks": [["resposta", "sinônimo aceito"]]. Lacuna é sempre {{n}} (nunca ___ ou \\boxed{}); dentro de fórmula também: "é $\\pi : {{0}} \\rightarrow {{1}}$.", fora de chaves de comando (\\frac{}{}, ^{}). Respostas sem LaTeX, que dê para digitar.
- short_answer: "accepted": ["resposta", "variações aceitas"], "keywords": ["palavras obrigatórias (opcional)"]
- numeric: "answer": número, "tolerance": número (opcional), "unit": "unidade (opcional)", "solution": "resolução passo a passo"
- ordering: "items": ["passo 1", "passo 2", "..."] (na ordem correta)
- matching: "pairs": [["termo", "correspondência"], ...] (3 a 6 pares)
- find_error: "steps": ["passo", ...], "wrongStep": índice do passo errado, "correction": "como corrigir"
- essay: "modelAnswer": "resposta modelo", "rubric": ["critério 1", "critério 2"]`;
  const retry = opts.retryProblems?.length
    ? `\n\nATENÇÃO: a tentativa anterior foi recusada por estes problemas: ${opts.retryProblems.join('; ')}. Gere a lição completa de novo, corrigindo isso.`
    : '';
  return { system, messages: [{ role: 'user', content: user + retry }], maxTokens: compact ? 3500 : 7000, temperature: retry ? 0.3 : 0.4, json: true };
}

export interface GeneratedLesson {
  sections: LessonSection[];
  newConcepts: Concept[];
  conceptIds: ID[];
  questions: Question[];
  rejected: { index: number; reason: string }[];
}

/** Extracts the JSON object from a model reply (tolerates ```json fences and stray text). */
export function extractJson(text: string): unknown {
  // Só tira a cerca ```json quando ela envolve a resposta inteira. Uma cerca no meio (```java dentro
  // de uma lição de programação) faz parte do texto, e antes era confundida com a resposta.
  let body = text.trim();
  const outer = /^```[a-zA-Z]*[ \t]*\n?([\s\S]*)```\s*$/.exec(body);
  if (outer) body = outer[1]!;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('JSON não encontrado na resposta.');
  const json = body.slice(start, end + 1);
  try {
    return JSON.parse(json);
  } catch {
    return JSON.parse(repairLatexEscapes(json));
  }
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, max = 4000): string => (typeof v === 'string' ? cleanMd(v).slice(0, max).trim() : '');
const strs = (v: unknown, max = 500): string[] => (Array.isArray(v) ? v.map((x) => str(x, max)).filter(Boolean) : []);
/** Texto mostrado ao aluno: revisado para as contas aparecerem como fórmula (nunca usar em respostas corrigidas). */
const prose = (v: unknown, max = 4000): string => tidyMath(str(v, max));
const proses = (v: unknown, max = 500): string[] => strs(v, max).map(tidyMath);
/**
 * Respostas de lacuna que o aluno consegue digitar: se a IA escreveu LaTeX ("\\mathcal{S}"), a forma
 * legível ("S") vem primeiro (é a mostrada como resposta esperada) e a original continua aceita.
 */
const typeableAnswers = (xs: string[]): string[] => {
  const out: string[] = [];
  for (const x of xs) {
    const plain = /[\\$]/.test(x) ? latexToReadable(x.replace(/^\$+|\$+$/g, '')) : x;
    for (const v of [plain, x]) if (v && !out.includes(v)) out.push(v);
  }
  return out;
};
const int = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) ? v : typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v) : null);

/** Generated text is shown as Markdown with HTML disabled; still drop tags and link/image syntax. */
export function cleanMd(s: string): string {
  return s
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\((?:https?|javascript|data):[^)]*\)/gi, '$1');
}

/** LaTeX for a formula card: drops `$` delimiters the model may add anyway. */
const latex = (v: unknown): string => str(v, 300).replace(/^\$+|\$+$/g, '').trim();

/**
 * Extra fields of the interactive section kinds. Returns undefined for plain kinds and null when an
 * interactive section is unusable (it is then dropped).
 */
function interactiveFields(kind: LessonSection['kind'], s: Obj): Partial<LessonSection> | null | undefined {
  if (kind === 'formula') {
    const formula = latex(s['formula']);
    if (!formula) return null;
    const variables = (Array.isArray(s['variables']) ? s['variables'] : [])
      .filter(isObj)
      .map((v) => ({ symbol: latex(v['symbol']).slice(0, 40), meaning: str(v['meaning'], 200) }))
      .filter((v) => v.symbol && v.meaning)
      .slice(0, 8);
    return { formula, variables };
  }
  if (kind === 'worked_example') {
    const steps = strs(s['steps'], 1200).slice(0, 8);
    return steps.length >= 2 ? { steps } : null;
  }
  if (kind === 'check') {
    const c = isObj(s['check']) ? s['check'] : s;
    const prompt = prose(c['prompt'], 600);
    const options = proses(c['options'], 300).slice(0, 5);
    const correct = int(Array.isArray(c['correct']) ? c['correct'][0] : c['correct']);
    if (prompt.length < 5 || options.length < 2 || correct == null || correct < 0 || correct >= options.length) return null;
    const explanation = prose(c['explanation'], 800) || undefined;
    return { check: { prompt, options, correct, ...(explanation ? { explanation } : {}) } };
  }
  return undefined;
}

// ── Qualidade mínima da lição ────────────────────────────────────────────────
// Às vezes a IA devolve um JSON válido mas sem conteúdo (seções de uma frase, texto genérico,
// repetido ou de exemplo). Essas lições são recusadas e geradas de novo.

/** A lição veio fraca: `problems` vai para o novo pedido, para a IA corrigir. */
export class LessonQualityError extends Error {
  constructor(readonly problems: string[]) {
    super('A lição gerada veio incompleta: ' + problems.join('; ') + '.');
  }
}

const PLACEHOLDER = /^(?:\.{2,}|…|markdown|texto|conteúdo|body|n\/?a|-+|tbd|todo|lorem ipsum.*)$/i;
const GENERIC = /^(?:nesta (?:lição|seção)|neste (?:tópico|passo)|vamos (?:aprender|estudar|ver)|agora vamos)[^.!?]{0,80}[.!?:]?$/i;
const TEACHING: LessonSection['kind'][] = ['intro', 'explanation', 'example', 'analogy', 'worked_example', 'formula', 'summary', 'common_mistake', 'tip'];

const words = (s: string) => s.replace(/\$[^$]*\$/g, ' x ').split(/\s+/).filter((w) => /\p{L}|\d/u.test(w)).length;
const sectionText = (s: LessonSection) => [s.body, ...(s.steps ?? []), ...(s.variables ?? []).map((v) => v.meaning)].join(' ');

/** Remove seções de enfeite: texto de exemplo, frase genérica sem conteúdo e seções repetidas. */
export function dropWeakSections(sections: LessonSection[]): void {
  const seen = new Set<string>();
  const keep = sections.filter((s) => {
    const body = s.body.trim();
    const interactive = s.kind === 'check' || s.kind === 'formula' || s.kind === 'worked_example';
    if (!interactive && (PLACEHOLDER.test(body) || GENERIC.test(body) || words(body) < 4)) return false;
    const key = normalizeText(body).slice(0, 160);
    if (key.length > 20 && seen.has(key)) return false;
    if (key.length > 20) seen.add(key);
    return true;
  });
  sections.splice(0, sections.length, ...keep);
}

/** O mínimo que uma lição precisa ter para valer a pena estudar. Lista vazia = ok. */
export function lessonQualityProblems(sections: LessonSection[], questions: Question[], opts: { compact?: boolean } = {}): string[] {
  const p: string[] = [];
  const teaching = sections.filter((s) => TEACHING.includes(s.kind));
  const total = teaching.reduce((n, s) => n + words(sectionText(s)), 0);
  const longest = Math.max(0, ...sections.filter((s) => s.kind === 'explanation' || s.kind === 'intro').map((s) => words(s.body)));
  const minTotal = opts.compact ? 90 : 150;
  if (total < minTotal) p.push(`pouco conteúdo (${total} palavras explicando; o mínimo é ${minTotal})`);
  if (longest < (opts.compact ? 35 : 50)) p.push('nenhuma explicação de verdade (cada "explanation" precisa de 60 a 180 palavras)');
  if (teaching.length < 2) p.push('poucas seções de ensino (precisa de introdução, explicação e resumo)');
  if (questions.length < (opts.compact ? 2 : 3)) p.push(`poucas questões válidas (${questions.length})`);
  return p;
}

export function parseGeneratedLesson(raw: unknown, ctx: LessonGenContext, opts: { compact?: boolean } = {}): GeneratedLesson {
  if (!isObj(raw)) throw new Error('A resposta não é um objeto JSON.');
  const pages = new Set(ctx.pages);
  const ref = (p: unknown, excerpt?: string): SourceRef[] => {
    const n = int(p);
    if (!ctx.materialId || n == null || !pages.has(n)) return [];
    return [{ materialId: ctx.materialId, page: n, ...(excerpt ? { excerpt: excerpt.slice(0, 200) } : {}) }];
  };

  const sections: LessonSection[] = [];
  for (const s of Array.isArray(raw['sections']) ? raw['sections'] : []) {
    if (!isObj(s)) continue;
    const kind = s['kind'] as LessonSection['kind'];
    const body = prose(s['body'], 6000);
    if (!SECTION_KINDS.includes(kind as (typeof SECTION_KINDS)[number])) continue;
    const extra = interactiveFields(kind, s);
    if (extra === null || (!extra && body.length < 10)) continue;
    const external = !ctx.topic && (s['external'] === true || kind === 'curiosity' && s['external'] !== false && !ref(s['page']).length);
    sections.push({ kind, title: tidyMath(str(s['title'], 120)).replace(/\s*\n+\s*/g, ' ') || undefined, body, external, sourceRefs: ref(s['page']), ...(extra || {}) });
  }
  dropWeakSections(sections);
  if (!sections.some((s) => s.kind === 'explanation' || s.kind === 'intro')) throw new LessonQualityError(['a lição não tem explicação']);

  // Concepts: reuse existing ones by normalized name.
  const byName = new Map(ctx.existingConcepts.map((c) => [normalizeText(c.name), c]));
  const newConcepts: Concept[] = [];
  const conceptIds = new Set<ID>(ctx.lesson.conceptIds);
  for (const c of Array.isArray(raw['concepts']) ? raw['concepts'] : []) {
    if (!isObj(c)) continue;
    const name = str(c['name'], 80);
    const definition = prose(c['definition'], 600);
    if (!name || !definition) continue;
    const key = normalizeText(name);
    let concept = byName.get(key);
    if (!concept) {
      const kind = CONCEPT_KINDS.includes(c['kind'] as (typeof CONCEPT_KINDS)[number]) ? (c['kind'] as Concept['kind']) : 'concept';
      const unitId = ctx.lesson.unitId;
      const trackId = ctx.trackId;
      concept = { id: newId('cpt_'), trackId, unitId, name, definition, kind, sourceRefs: ref(c['page']) };
      byName.set(key, concept);
      newConcepts.push(concept);
    }
    conceptIds.add(concept.id);
  }

  const questions: Question[] = [];
  const rejected: { index: number; reason: string }[] = [];
  const rawQs = Array.isArray(raw['questions']) ? raw['questions'] : [];
  rawQs.forEach((q, index) => {
    try {
      const conceptName = isObj(q) ? str(q['concept'], 80) : '';
      const concept = conceptName ? byName.get(normalizeText(conceptName)) : undefined;
      const ids = concept ? [concept.id] : [...conceptIds].slice(0, 1);
      const built = buildQuestion(q, { lessonId: ctx.lesson.id, unitId: ctx.lesson.unitId, conceptIds: ids, sourceRefs: isObj(q) ? ref(q['page']) : [] });
      questions.push(built);
    } catch (e) {
      rejected.push({ index, reason: (e as Error).message });
    }
  });
  if (!questions.length) throw new Error('Nenhuma questão gerada passou na validação.');
  const problems = lessonQualityProblems(sections, questions, { compact: opts.compact });
  if (problems.length) throw new LessonQualityError(problems);
  return { sections, newConcepts, conceptIds: [...conceptIds], questions, rejected };
}

/**
 * Builds a domain question from generated JSON and checks it is self-consistent: the
 * declared correct answer must be graded as correct by the same engine students use.
 */
export function buildQuestion(q: unknown, base: { lessonId: ID | null; unitId: ID; conceptIds: ID[]; sourceRefs: SourceRef[] }): Question {
  if (!isObj(q)) throw new Error('questão não é um objeto');
  const type = q['type'] as Question['type'];
  if (!QUESTION_TYPES.includes(type as (typeof QUESTION_TYPES)[number])) throw new Error(`tipo desconhecido: ${String(type)}`);
  const prompt = prose(q['prompt'], 2000);
  if (prompt.length < 5 && type !== 'fill_blank') throw new Error('enunciado vazio');
  const d = int(q['difficulty']);
  const common = {
    id: newId('qst_'),
    lessonId: base.lessonId,
    unitId: base.unitId,
    conceptIds: base.conceptIds,
    difficulty: (d && d >= 1 && d <= 5 ? d : 3) as Level5,
    prompt,
    ...(prose(q['context'], 3000) ? { context: prose(q['context'], 3000) } : {}),
    explanation: prose(q['explanation'], 2000),
    hints: proses(q['hints']).slice(0, 3),
    variantGroup: str(q['variant'], 80) ? `ai:${normalizeText(str(q['variant'], 80))}` : null,
    sourceRefs: base.sourceRefs,
    origin: 'ai' as const,
    validated: true,
  };
  let out: Question;
  let ideal: Answer | null;
  switch (type) {
    case 'multiple_choice': {
      const options = proses(q['options']);
      const fb = proses(q['optionFeedback']);
      const correct = (Array.isArray(q['correct']) ? q['correct'] : [q['correct']]).map(int).filter((x): x is number => x != null);
      if (options.length < 2 || options.length > 6) throw new Error('múltipla escolha precisa de 2 a 6 opções');
      if (new Set(options.map((o) => normalizeText(o))).size !== options.length) throw new Error('opções repetidas');
      if (!correct.length || correct.some((i) => i < 0 || i >= options.length)) throw new Error('índice de resposta correta inválido');
      const opts = options.map((text, i) => ({ id: String.fromCharCode(97 + i), text, ...(fb[i] ? { feedback: fb[i] } : {}) }));
      out = { ...common, type, options: opts, correctOptionIds: [...new Set(correct)].map((i) => opts[i]!.id) };
      ideal = { type, optionIds: out.correctOptionIds };
      break;
    }
    case 'true_false': {
      if (typeof q['answer'] !== 'boolean') throw new Error('verdadeiro/falso sem resposta booleana');
      out = { ...common, type, answer: q['answer'] };
      ideal = { type, value: q['answer'] };
      break;
    }
    case 'fill_blank': {
      const blanks = (Array.isArray(q['blanks']) ? q['blanks'] : []).map((b) => ({ accepted: typeableAnswers(Array.isArray(b) ? strs(b, 120) : strs([b], 120)) }));
      // Lacunas dentro de fórmula (\(\pi : {{0}}\)) e variantes (\boxed{}, \square, ___) viram o formato do app.
      const template = normalizeBlankTemplate(str(q['template'], 2000), blanks.length);
      const marks = [...template.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
      if (!blanks.length || blanks.some((b) => !b.accepted.length)) throw new Error('lacuna sem resposta');
      if (marks.length !== blanks.length || marks.some((m, i) => m !== i)) throw new Error('marcadores {{n}} não correspondem às lacunas');
      out = { ...common, type, prompt: common.prompt || 'Complete:', template, blanks };
      ideal = { type, values: blanks.map((b) => b.accepted[0]!) };
      break;
    }
    case 'short_answer': {
      const accepted = strs(q['accepted'], 200);
      if (!accepted.length) throw new Error('resposta curta sem respostas aceitas');
      const kw = strs(q['keywords'], 60);
      if (kw.some((k) => !normalizeText(accepted[0]!).includes(normalizeText(k)))) throw new Error('palavra-chave obrigatória ausente da resposta aceita');
      out = { ...common, type, accepted, ...(kw.length ? { requiredKeywords: kw } : {}) };
      ideal = { type, text: accepted[0]! };
      break;
    }
    case 'numeric': {
      const answer = typeof q['answer'] === 'number' ? q['answer'] : Number.NaN;
      if (!Number.isFinite(answer)) throw new Error('resposta numérica inválida');
      const tol = typeof q['tolerance'] === 'number' && q['tolerance'] >= 0 ? q['tolerance'] : undefined;
      const rel = typeof q['relTolerance'] === 'number' && q['relTolerance'] >= 0 && q['relTolerance'] < 0.5 ? q['relTolerance'] : undefined;
      out = { ...common, type, answer, ...(tol != null ? { tolerance: tol } : {}), ...(rel != null ? { relTolerance: rel } : {}), ...(str(q['unit'], 30) ? { unit: str(q['unit'], 30) } : {}), ...(str(q['solution']) ? { solution: str(q['solution']) } : {}) };
      ideal = { type, text: String(answer).replace('.', ',') };
      break;
    }
    case 'ordering': {
      const items = strs(q['items']);
      if (items.length < 3 || items.length > 8) throw new Error('ordenação precisa de 3 a 8 itens');
      if (new Set(items.map((i) => normalizeText(i))).size !== items.length) throw new Error('itens repetidos');
      out = { ...common, type, items: items.map((text, i) => ({ id: `s${i + 1}`, text })) };
      ideal = { type, itemIds: out.items.map((i) => i.id) };
      break;
    }
    case 'matching': {
      const pairs = (Array.isArray(q['pairs']) ? q['pairs'] : [])
        .map((p) => (Array.isArray(p) ? { left: str(p[0], 200), right: str(p[1], 200) } : isObj(p) ? { left: str(p['left'], 200), right: str(p['right'], 200) } : null))
        .filter((p): p is { left: string; right: string } => !!p && !!p.left && !!p.right);
      if (pairs.length < 2 || pairs.length > 8) throw new Error('associação precisa de 2 a 8 pares');
      if (new Set(pairs.map((p) => normalizeText(p.right))).size !== pairs.length) throw new Error('correspondências repetidas');
      out = { ...common, type, pairs };
      ideal = { type, rightForLeft: pairs.map((p) => p.right) };
      break;
    }
    case 'find_error': {
      const steps = strs(q['steps'], 600);
      const w = int(q['wrongStep']);
      const correction = str(q['correction'], 1000);
      if (steps.length < 2 || w == null || w < 0 || w >= steps.length || !correction) throw new Error('"encontre o erro" incompleto');
      out = { ...common, type, steps, wrongStepIndex: w, correction };
      ideal = { type, stepIndex: w };
      break;
    }
    case 'essay': {
      const modelAnswer = str(q['modelAnswer'], 3000);
      const rubric = strs(q['rubric'], 300);
      if (!modelAnswer || !rubric.length) throw new Error('dissertativa sem resposta modelo ou critérios');
      out = { ...common, type, modelAnswer, rubric };
      ideal = null;
      break;
    }
  }
  if (!out.explanation) out.explanation = `Resposta: ${expectedAnswerText(out)}`;
  if (ideal && !grade(out, ideal).correct) throw new Error('a resposta declarada não é aceita pela correção');
  return out;
}

/** Applies a generated lesson: generated sections first, the original material text kept at the end. */
export function applyGeneratedLesson(lesson: Lesson, g: GeneratedLesson): Lesson {
  const original = lesson.sections.filter((s) => s.kind === 'source_text').map((s) => ({ ...s, title: s.title?.replace(/^Do material/, 'Texto original do material') }));
  return { ...lesson, sections: [...g.sections, ...original], conceptIds: g.conceptIds, status: 'ready', origin: 'ai' };
}

// ── Tutor ────────────────────────────────────────────────────────────────────

export function buildTutorRequest(opts: { q: Question; given: string; feedback: string[]; sourceExcerpt?: string; followUp?: string }): AiRequest {
  const { q } = opts;
  const statement = q.type === 'fill_blank' ? `${q.prompt}\n${blankTemplateToMarkdown(q.template, q.blanks.length, '____')}` : q.prompt;
  const content = `QUESTÃO:
${q.context ? q.context + '\n\n' : ''}${statement}
${q.type === 'multiple_choice' ? q.options.map((o, i) => `${String.fromCharCode(65 + i)}) ${o.text}`).join('\n') : ''}

RESPOSTA DO ESTUDANTE: ${opts.given || '(em branco)'}
RESPOSTA ESPERADA: ${expectedAnswerText(q)}
${q.explanation ? 'EXPLICAÇÃO CADASTRADA: ' + q.explanation : ''}
${opts.feedback.length ? 'OBSERVAÇÕES DA CORREÇÃO: ' + opts.feedback.join(' ') : ''}
${opts.sourceExcerpt ? `\nTRECHO DO MATERIAL:\n"""\n${opts.sourceExcerpt.slice(0, 3000)}\n"""` : ''}
${opts.followUp ? `\nPERGUNTA DO ESTUDANTE: ${opts.followUp.slice(0, 600)}` : ''}`;
  return {
    system:
      'Você é um tutor paciente. Explique em português do Brasil, em até 180 palavras, por que a resposta do estudante não está correta, qual é o raciocínio esperado (passo a passo, se houver cálculo) e uma dica para lembrar. Baseie-se no material; se precisar ir além dele, diga isso. Não repita o enunciado. Markdown simples, sem HTML, $...$ para matemática.',
    messages: [{ role: 'user', content }],
    maxTokens: 700,
    temperature: 0.3,
  };
}

export function connectivityRequest(): AiRequest {
  // Reasoning models (gpt-oss, qwen3…) spend tokens thinking before the answer: 10 tokens cut the reply.
  return { messages: [{ role: 'user', content: 'Responda apenas com a palavra: ok' }], maxTokens: 512, temperature: 0 };
}
