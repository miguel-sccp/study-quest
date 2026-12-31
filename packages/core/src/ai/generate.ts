import { blankTemplateToMarkdown, healLatexControls, latexToReadable, normalizeBlankTemplate, repairLatexEscapes, tidyMath } from './mathText';
import type { Answer, Concept, ID, Lesson, LessonSection, Level5, Question, SourceRef } from '../domain/types';
import { grade, expectedAnswerText } from '../engine/grading';
import { hasKeyword, readablePowers } from '../engine/answerText';
import { asSelfCheck, isUnfairShortAnswer } from '../engine/openQuestion';
import { perMoleculeSlip } from '../engine/reactions';
import { sameList } from '../engine/options';
import { normalizeText } from '../engine/text';
import { newId } from '../util/id';
import { essentialsFor, factsFor, missingTopics, moneyBeforeReal, sharedAnswer, unbalancedFormula, wrongFacts, wrongInflationLoss, wrongSums, supportedByPage } from './checks';
import { animalSlip, optionSlip } from './foodChain';
import { withoutStockOpening } from './opening';
import { describeFigure, parseFigure } from './figure';
import { asksForFigure, figureProblem, mentionsFigure } from './figureCheck';
import { addMissingFigures } from './figureGuess';
import { pointsAtOthers, provenWrong, statedVerdict, taughtRubric, trophicSlip, weakReason, withoutTrophicSlip } from './questionRules';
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
  topic?: { subject: string; goal: string; focus?: string; /** Nomes, fatos e ideias que a lição tem que citar (planejados no sumário). */ must?: string[] };
}

const SECTION_KINDS = ['intro', 'explanation', 'example', 'analogy', 'curiosity', 'tip', 'common_mistake', 'summary', 'formula', 'worked_example', 'check'] as const;
const CONCEPT_KINDS = ['concept', 'definition', 'formula', 'procedure', 'fact'] as const;
const QUESTION_TYPES = ['multiple_choice', 'true_false', 'fill_blank', 'short_answer', 'numeric', 'ordering', 'matching', 'find_error', 'essay'] as const;

/** Material text sent to the AI is capped; the lesson already corresponds to a few pages. */
export const MAX_SOURCE_CHARS = 14_000;
/** Models on the student's own computer write a few tokens per second: ask for a shorter lesson. */
export const MAX_SOURCE_CHARS_LOCAL = 8_000;

/**
 * Imagem da questão: a IA manda só os dados e o app desenha e confere (ai/figure.ts, ai/figureCheck.ts).
 * Cada área recebe só os desenhos que servem para ela, para o pedido não crescer à toa.
 */
const FIGURE_KINDS: { for: RegExp; text: string }[] = [
  { for: /mat|fis|qui|bio|cie|geo|soc|eco|est/, text: '{"kind":"chart","style":"bars|line","title":"...","unit":"...","data":[["Jan",12],["Fev",8]]}: valor de um item, o maior, o menor, a diferença entre dois, a média ou o total. Dados inventados: diga que é exemplo.' },
  { for: /mat|fis/, text: '{"kind":"graph","a":1,"b":-2,"c":-3} (ax² + bx + c; reta: a = 0): raízes, vértice, corte no eixo y, f(2) ou qual é a função.' },
  { for: /mat|fis/, text: '{"kind":"right_triangle","legs":[8,null],"hyp":17,"unit":"cm"} ou {"kind":"angles","values":[50,60,null]}: o que falta.' },
  { for: /mat/, text: '{"kind":"rectangle","width":8,"height":5,"unit":"m"} ou {"kind":"circle","radius":5,"unit":"cm"}: área, perímetro ou diagonal.' },
  { for: /mat/, text: '{"kind":"fraction","total":8,"filled":3}: fração pintada. {"kind":"number_line","from":-5,"to":5,"points":[["A",-3],["B",2]]}: valor de um ponto ou distância.' },
  { for: /fis|cie/, text: '{"kind":"circuit","mode":"series|parallel","volts":12,"ohms":[4,2]}: resistência equivalente, corrente ou potência total. {"kind":"forces","right":20,"left":8,"mass":4}: força resultante ou aceleração.' },
  { for: /qui|cie/, text: '{"kind":"atom","symbol":"Na"} (até Z = 20): elétrons de valência, camadas ou número atômico; com "hideName":true, qual é o elemento.' },
  { for: /bio|qui|cie|geo|his|fil|soc|lin|out/, text: '{"kind":"chain","loop":false,"items":["Capim","Gafanhoto","Sapo","Cobra"],"hide":2}: etapa que falta num processo, ciclo ("loop":true) ou cadeia alimentar; a resposta é o item escondido, igual.' },
  { for: /his|geo|fil|soc|lin|out/, text: '{"kind":"timeline","events":[[1930,"Revolução de 1930"],[1937,"Estado Novo"],[1945,"Fim do Estado Novo"]],"hide":1}: o fato que falta (ou o ano, com "hideYear":true), só com o que está nas seções.' },
];
const FIGURE_AREAS: [string, RegExp][] = [
  ['mat', /matem|math|geometr|algebr|estatist|statist|trigonom|aritmet|calculo|financeir/], ['fis', /fisic|physic|mecanic|eletric|circuit|optic|termodin/], ['qui', /quimic|chemis/],
  ['bio', /biolog|ecolog|genetic|anatom|citolog/], ['cie', /cienc|scien/], ['geo', /geograf|geogr/], ['his', /histor/], ['fil', /filosof|philos/], ['soc', /sociolog|atualidad/], ['eco', /econom|administ/],
  ['lin', /portugu|literat|redac|gramat|ingles|english|espanhol|espanol|arte/],
];

function figureGuide(ctx: LessonGenContext): string {
  const area = (s: string) => FIGURE_AREAS.filter(([, re]) => re.test(normalizeText(s))).map(([id]) => id);
  // A matéria escolhida decide; sem ela (material importado), o título; sem pista nenhuma, os que servem para tudo.
  const found = area(ctx.topic?.subject ?? '');
  const guess = found.length ? found : area(`${ctx.trackTitle} ${ctx.unitTitle} ${ctx.lesson.title}`);
  const areas = guess.length ? guess : ['soc'];
  const kinds = FIGURE_KINDS.filter((k) => areas.some((a) => k.for.test(a)));
  return `IMAGEM: se um destes desenhos servir ao assunto, é obrigatório pôr "figure" em 2 ou 3 questões (multiple_choice, numeric, short_answer). O app desenha e refaz a conta: a que não bater é jogada fora. Diga "no gráfico", "na figura" ou "no esquema", sem repetir os dados. O que se pergunta fica null ou em "hide". Nas contas, use números novos, que não estão neste pedido nem nos exemplos da lição. Cada imagem pergunta uma coisa diferente (num triângulo, uma pede a hipotenusa e a outra, um cateto). A imagem mostra o próprio assunto da lição: não ponha um triângulo numa lição que não é de triângulo.
${kinds.map((k) => `- ${k.text}`).join('\n')}`;
}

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
          'Antes de responder, releia cada frase que diz quem participou, onde, quando ou quem apoiou quem. Se não tiver certeza de um nome, estado, país ou data, tire esse detalhe: uma frase mais simples é melhor que uma errada.',
          'Em História, Geografia, Filosofia, Sociologia e Atualidades: cite os personagens, fatos e conceitos centrais que todo livro didático traz sobre o assunto, em ordem, ligando causa e consequência. Só escreva porcentagem, quantidade ou data exata se for um dado muito conhecido; na dúvida, explique sem o número. Use a moeda da época (o real só existe desde julho de 1994). Perda de poder de compra não é igual à inflação: com inflação de 50%, perde-se um terço.',
        ]
      : [
          'Toda fórmula do material vira uma seção "formula": a fórmula em LaTeX, o significado de cada símbolo e quando usar. Depois dela, um "worked_example" que aplica a fórmula passo a passo, com números.',
          'Use SOMENTE as informações do MATERIAL fornecido. Se acrescentar algo que não está no material (exemplo do cotidiano, curiosidade, analogia), marque a seção com "external": true.',
          'Nunca invente dados, datas, fórmulas ou números que não estejam no material. Se o material for insuficiente para algo, não gere esse item.',
          'Se o MATERIAL estiver ilegível, cortado ou com pouco texto, NÃO devolva uma lição vazia: ensine o assunto do título da lição com conteúdo correto de livro didático e marque essas seções com "external": true.',
        ]),
    'QUALIDADE OBRIGATÓRIA: cada "explanation" tem de 60 a 180 palavras, explica o porquê (não só o quê) e traz um exemplo concreto. A "intro" abre como um bom professor começa a aula: 1 a 3 frases com uma situação do dia a dia, um caso real ou uma pergunta que o assunto responde. O "summary" lista em tópicos as 3 a 5 ideias principais.',
    'Nunca comece com "Nesta lição", "Objetivo da lição", "Você vai aprender" ou "Vamos estudar", nem use "Introdução", "Objetivo" ou "Resumo da lição" como título: o título diz o assunto do passo. Corte frase bonita que não ensina nada ("de forma ordenada, evitando perdas caóticas").',
    'Proibido: seções vazias, texto genérico ("neste tópico vamos ver..." sem explicar nada), repetir a mesma frase em seções diferentes, copiar o enunciado deste pedido, usar "..." ou textos de exemplo como "markdown" ou "texto".',
    'REGRAS DAS QUESTÕES (valem também para "check"). Uma questão que quebre qualquer uma é jogada fora:',
    '1. Só pergunte o que está escrito nas seções. Cada resposta e cada critério de "rubric" tem que aparecer explicado na lição: se não aparece, ensine antes ou não pergunte.',
    '2. Use os nomes e a numeração dos livros didáticos, iguais na lição inteira. Se o enunciado dá um número e um nome ("terceiro nível (consumidores secundários)"), confira se os dois são a mesma coisa.',
    '3. "true_false" é fato, não opinião nem pegadinha: não use "a única", "sempre" ou "nunca", e a afirmação falsa contraria uma frase da lição.',
    '4. Em "numeric", resolva primeiro em "solution", passo a passo com os valores do enunciado, e só então copie o resultado para "answer".',
    '5. Não repita nas questões a pergunta de um "check": mude a situação ou os números.',
    '6. Alternativa errada é um erro que um aluno comete de verdade, nunca um absurdo que entrega a resposta. Não use "todas as anteriores" nem "A e B": a tela embaralha as alternativas.',
    'Em "multiple_choice" e "check", leia as alternativas uma por uma: só as marcadas em "correct" podem estar certas. Nunca ponha a mesma resposta escrita de outro jeito ("7 + 2·(-1)" e "7 + (3-1)·(-1)", "a1 + 5r" e "a1 + (6-1)r") nem um caso especial que também serve (5, 5, 5, 5 é PA de razão 0). O erro de uma alternativa tem que mudar o resultado.',
    'Pergunta que pede explicação ("como", "por que", "qual é a relação", "qual é o papel") nunca é "short_answer": use "multiple_choice" ou "essay". "short_answer" é só para nome, termo ou número que tem um jeito só de responder.',
    'Equação química: escreva balanceada, com \\ce{...}. Em pergunta "por molécula", divida pelo coeficiente da equação (2 H2O liberam 4 elétrons: cada uma libera 2).',
    'Questão "ordering" só quando a ordem é única e dá para provar com números: fatos de anos diferentes ("orderBy": "time", com o ano de cada um em "keys") ou valores do menor para o maior ("orderBy": "size", com o valor de cada um em "keys"). A "explanation" mostra a mesma ordem de "items". Nunca peça para ordenar causas, fatores, características ou passos que poderiam trocar de lugar.',
    'Escreva em Markdown simples, sem HTML e sem links. Use $...$ para matemática (LaTeX) e $$...$$ para uma conta em linha própria; nunca ponha contas em bloco de código nem entre crases. No texto, decimal é com vírgula: 0,10 (em LaTeX, 0{,}10).',
    'A seção "formula" é só para fórmulas de matemática e ciências. Comando de terminal, código ou sintaxe de programação (ex.: javac Arquivo.java) nunca vai em "formula": mostre numa "explanation" ou "example" com bloco de código Markdown (```).',
    'Responda apenas com um objeto JSON válido, sem texto antes ou depois.',
  ].join('\n');
  const user = `TRILHA: ${ctx.trackTitle}
UNIDADE: ${ctx.unitTitle}
LIÇÃO: ${ctx.lesson.title}
${ctx.topic
    ? `MATÉRIA: ${ctx.topic.subject}
OBJETIVO DA LIÇÃO: ${ctx.topic.goal || ctx.lesson.title}${ctx.topic.focus ? `\nFOCO DO ESTUDANTE: ${ctx.topic.focus}` : ''}${mustCover(ctx).all.length ? `\nNÃO PODE FALTAR (explique cada um): ${mustCover(ctx).all.join('; ')}` : ''}${factsFor(ctx.trackTitle + ' ' + ctx.unitTitle, `${ctx.lesson.title} ${ctx.topic.goal}`).map((f) => `\nFATOS CERTOS (não contradiga): ${f}`).join('')}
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
- fill_blank: "prompt": instrução curta, sem repetir a frase nem escrever {{0}}, "template": "texto com {{0}} no lugar da lacuna", "blanks": [["resposta", "sinônimo aceito", "outro sinônimo"]], com todas as palavras que um professor aceitaria. Lacuna é sempre {{n}} (nunca ___ ou \\boxed{}); dentro de fórmula também: "é $\\pi : {{0}} \\rightarrow {{1}}$.", fora de chaves de comando (\\frac{}{}, ^{}). Respostas sem LaTeX, que dê para digitar.
- short_answer: "accepted": ["nome, termo ou número (até 4 palavras, sem LaTeX)", "todas as variações aceitas"], "keywords": ["palavras obrigatórias (opcional)"]
- numeric: "solution": "resolução passo a passo, terminando no resultado", "answer": o resultado da solution (número), "tolerance": número (opcional), "unit": "unidade (opcional)"
- ordering: "orderBy": "time"|"size", "items": ["fato ou valor, sem escrever o ano ou o número", "..."] (3 a 6, na ordem correta), "keys": [ano ou valor de cada item, sempre crescente]
- matching: "pairs": [["termo", "correspondência"], ...] (3 a 6 pares)
- find_error: "steps": ["passo", ...], "wrongStep": índice do passo errado, "correction": "como corrigir"
- essay: "modelAnswer": "resposta modelo", "rubric": ["critério 1", "critério 2"]${compact ? '' : `\n\n${figureGuide(ctx)}`}`;
  const retry = opts.retryProblems?.length
    ? `\n\nATENÇÃO: a tentativa anterior foi recusada por estes problemas: ${opts.retryProblems.join('; ')}. Gere a lição completa de novo, corrigindo isso.`
    : '';
  return { system, messages: [{ role: 'user', content: user + retry }], maxTokens: compact ? 3500 : 7000, temperature: retry ? 0.3 : 0.4, json: true };
}

/** O que a lição tem que citar: a lista do app para o assunto e o que foi planejado no sumário. */
function mustCover(ctx: LessonGenContext): { fixed: string[]; planned: string[]; all: string[] } {
  if (!ctx.topic) return { fixed: [], planned: [], all: [] };
  const fixed = essentialsFor(ctx.trackTitle + ' ' + ctx.unitTitle, `${ctx.lesson.title} ${ctx.topic.goal}`);
  const planned = ctx.topic.must ?? [];
  return { fixed, planned, all: [...new Set([...fixed.map((x) => x.split('|')[0]!), ...planned])] };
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
    return healLatexControls(JSON.parse(json) as unknown);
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
    const plain = readablePowers(/[\\$]/.test(x) ? latexToReadable(x.replace(/^\$+|\$+$/g, '')) : x);
    for (const v of [plain, x]) if (v && !out.includes(v)) out.push(v);
  }
  return out;
};
const int = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) ? v : typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v) : null);

/** Generated text is shown as Markdown with HTML disabled; still drop tags and link/image syntax. */
export function cleanMd(s: string): string {
  return s
    // Quebra de linha que a IA escapou duas vezes e apareceria escrita ("plantas.\\n- Consumidores"). "\\nu" e "\\neq" são fórmula.
    .replace(/\\n(?=\s|[-*•\d]|\\n|\p{Lu}|$)/gu, '\n')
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
      .map((v) => ({ symbol: latex(v['symbol']).slice(0, 40), meaning: trophicSlip(str(v['meaning'], 200)) ? str(v['meaning'], 200).replace(/\s*\([^)]*\)/g, '') : str(v['meaning'], 200) }))
      .filter((v) => v.symbol && v.meaning)
      .slice(0, 8);
    return { formula, variables };
  }
  if (kind === 'worked_example') {
    const steps = proses(s['steps'], 1200).slice(0, 8);
    // Exemplo resolvido com conta errada ensina errado: sai da lição.
    return steps.length >= 2 && !wrongSums(steps.join('\n')).length ? { steps } : null;
  }
  if (kind === 'check') {
    const c = isObj(s['check']) ? s['check'] : s;
    const prompt = prose(c['prompt'], 600);
    const options = proses(c['options'], 300).slice(0, 5);
    const correct = int(Array.isArray(c['correct']) ? c['correct'][0] : c['correct']);
    if (prompt.length < 5 || options.length < 2 || correct == null || correct < 0 || correct >= options.length) return null;
    const explanation = prose(c['explanation'], 800) || undefined;
    // Duas opções certas ou fato trocado: melhor a lição sem esta pergunta.
    if (sharedAnswer(prompt, options, [correct]) || pointsAtOthers(options, [correct]) || wrongFacts(`${options[correct]}. ${explanation ?? ''}`).length || trophicSlip(prompt) || trophicSlip(explanation ?? '') || animalSlip(explanation ?? '', prompt) || optionSlip(prompt, options, [correct], explanation)) return null;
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
export function lessonQualityProblems(sections: LessonSection[], questions: Question[], opts: { compact?: boolean; lenient?: boolean } = {}): string[] {
  const p: string[] = [];
  const teaching = sections.filter((s) => TEACHING.includes(s.kind));
  const total = teaching.reduce((n, s) => n + words(sectionText(s)), 0);
  const longest = Math.max(0, ...sections.filter((s) => s.kind === 'explanation' || s.kind === 'intro').map((s) => words(s.body)));
  const minTotal = opts.compact ? 90 : 150;
  if (total < minTotal) p.push(`pouco conteúdo (${total} palavras explicando; o mínimo é ${minTotal})`);
  // Na última tentativa, uma explicação um pouco curta vale mais do que o aluno ficar sem a lição.
  if (longest < (opts.compact || opts.lenient ? 35 : 50)) p.push('nenhuma explicação de verdade (cada "explanation" precisa de 60 a 180 palavras)');
  if (teaching.length < 2) p.push('poucas seções de ensino (precisa de introdução, explicação e resumo)');
  if (questions.length < (opts.compact ? 2 : 3)) p.push(`poucas questões válidas (${questions.length})`);
  return p;
}

export function parseGeneratedLesson(raw: unknown, ctx: LessonGenContext, opts: { compact?: boolean; /** Última tentativa: aceita a lição mesmo sem tudo que era para citar. */ lenient?: boolean } = {}): GeneratedLesson {
  if (!isObj(raw)) throw new Error('A resposta não é um objeto JSON.');
  const pages = new Set(ctx.pages);
  // Só cita a página quando o trecho tem a ver com o que está nela.
  const ref = (p: unknown, body: string, excerpt?: string): SourceRef[] => {
    const n = int(p);
    if (!ctx.materialId || n == null || !pages.has(n) || !supportedByPage(body, ctx.sourceText, n)) return [];
    return [{ materialId: ctx.materialId, page: n, ...(excerpt ? { excerpt: excerpt.slice(0, 200) } : {}) }];
  };

  const sections: LessonSection[] = [];
  for (const s of Array.isArray(raw['sections']) ? raw['sections'] : []) {
    if (!isObj(s)) continue;
    const kind = s['kind'] as LessonSection['kind'];
    // Frase com o nível trófico trocado sai, sem refazer a lição (cada nova tentativa é mais um pedido de IA).
    const body = kind === 'source_text' || kind === 'common_mistake' ? prose(s['body'], 6000) : withoutTrophicSlip(prose(s['body'], 6000));
    if (!SECTION_KINDS.includes(kind as (typeof SECTION_KINDS)[number])) continue;
    const extra = interactiveFields(kind, s);
    if (extra === null || (!extra && body.length < 10)) continue;
    const refs = ref(s['page'], body);
    const cited = int(s['page']) != null && pages.has(int(s['page'])!);
    // Citou a página, mas o que diz não está nela: aparece como complemento, e não como "Fonte: material".
    const external = !ctx.topic && (s['external'] === true || (kind === 'curiosity' && s['external'] !== false && !refs.length) || (cited && !refs.length));
    sections.push(withoutStockOpening({ kind, title: tidyMath(str(s['title'], 120)).replace(/\s*\n+\s*/g, ' ') || undefined, body, external, sourceRefs: refs, ...(extra || {}) }));
  }
  dropWeakSections(sections);
  if (opts.lenient) {
    // Segunda tentativa: tira só os pedaços errados, para o aluno não ficar sem a lição.
    const wrong = (s: LessonSection) => {
      const text = `${s.body}\n${s.check?.explanation ?? ''}`;
      return (s.kind !== 'common_mistake' && wrongSums(s.body).length > 0) || (!!ctx.topic && (moneyBeforeReal(text).length > 0 || wrongInflationLoss(text).length > 0 || wrongFacts(`${text}\n${s.formula ?? ''}`).length > 0 || unbalancedFormula(s.formula ?? '')));
    };
    sections.splice(0, sections.length, ...sections.filter((s) => !wrong(s)));
  }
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
      concept = { id: newId('cpt_'), trackId, unitId, name, definition, kind, sourceRefs: ref(c['page'], `${name} ${definition}`) };
      byName.set(key, concept);
      newConcepts.push(concept);
    }
    conceptIds.add(concept.id);
  }

  const questions: Question[] = [];
  const indexes: number[] = [];
  const rejected: { index: number; reason: string }[] = [];
  const rawQs = Array.isArray(raw['questions']) ? raw['questions'] : [];
  const lessonText = sections.map((s) => `${s.body}\n${s.formula ?? ''}`).join('\n');
  const taught = [...sections.map((s) => `${s.title ?? ''} ${sectionText(s)} ${s.formula ?? ''} ${s.check ? `${s.check.prompt} ${s.check.options[s.check.correct]} ${s.check.explanation ?? ''}` : ''}`), ...[...byName.values()].map((c) => `${c.name} ${c.definition}`), ctx.sourceText].join('\n');
  rawQs.forEach((q, index) => {
    try {
      const conceptName = isObj(q) ? str(q['concept'], 80) : '';
      const concept = conceptName ? byName.get(normalizeText(conceptName)) : undefined;
      const ids = concept ? [concept.id] : [...conceptIds].slice(0, 1);
      const built = buildQuestion(q, { lessonId: ctx.lesson.id, unitId: ctx.lesson.unitId, conceptIds: ids, sourceRefs: isObj(q) ? ref(q['page'], `${str(q['prompt'], 2000)} ${str(q['context'], 2000)} ${str(q['explanation'], 2000)}`) : [], lessonText });
      if (built.type === 'essay') {
        built.rubric = taughtRubric(built.rubric, taught);
        if (!built.rubric.length) throw new Error('a dissertativa cobra o que a lição não ensinou');
      }
      questions.push(built);
      indexes.push(index);
    } catch (e) {
      rejected.push({ index, reason: (e as Error).message });
    }
  });
  if (!questions.length) throw new Error('Nenhuma questão gerada passou na validação.');
  // As fracas saem só enquanto sobra questão boa: tirar demais faria a lição ser refeita, com outro pedido de IA.
  const quick = sections.flatMap((s) => (s.check ? [{ prompt: s.check.prompt, answer: s.check.options[s.check.correct] ?? '' }] : []));
  for (let i = questions.length - 1; i >= 0 && questions.length > (opts.compact ? 3 : 5); i--) {
    const reason = weakReason(questions[i]!, taught, quick, questions.slice(0, i));
    if (reason) {
      rejected.push({ index: indexes[i]!, reason });
      questions.splice(i, 1);
    }
  }
  const problems = lessonQualityProblems(sections, questions, { compact: opts.compact, lenient: opts.lenient });
  const full = [...sections.map((s) => `${s.title ?? ''} ${sectionText(s)} ${s.formula ?? ''} ${s.check?.prompt ?? ''} ${s.check?.explanation ?? ''}`), ...questions.map((q) => (q.type === 'true_false' && !q.answer ? q.explanation : `${q.prompt} ${q.explanation}`))].join('\n');
  const must = mustCover(ctx);
  if (!opts.lenient) {
    const missing = missingTopics(full, must.fixed, must.planned);
    if (missing.length) problems.push(`faltou explicar: ${missing.join(', ')}`);
  }
  if (ctx.topic && !opts.lenient) {
    const money = moneyBeforeReal(full);
    if (money.length) problems.push(`usou R$ numa época em que o real não existia ("${money[0]}")`);
    const facts = wrongFacts(full);
    if (facts.length) problems.push(`fato errado: ${facts.join('; ')}`);
    const bad = sections.find((s) => unbalancedFormula(s.formula ?? ''));
    if (bad) problems.push(`equação química que não fecha (${bad.formula})`);
    const loss = wrongInflationLoss(full);
    if (loss.length) problems.push(`a perda do poder de compra não bate com a inflação ("${loss[0]}")`);
  }
  const sums = sections.flatMap((s) => (s.kind === 'common_mistake' || s.kind === 'source_text' ? [] : wrongSums(s.body)));
  if (sums.length) problems.push(`conta errada na lição (${sums[0]})`);
  if (problems.length) throw new LessonQualityError(problems);
  return { sections, newConcepts, conceptIds: [...conceptIds], questions: addMissingFigures(questions, lessonText), rejected };
}

/** Explicação de verdade da questão. As antigas sem explicação guardavam "Resposta: X", que não explica nada. */
export function explanationOf(q: Question): string {
  return q.explanation.trim() === `Resposta: ${expectedAnswerText(q)}`.trim() ? '' : q.explanation;
}

/** Causas, fatores e características acontecem juntos: não têm primeira nem segunda. */
const UNORDERED = /\b(?:causas?|fator(?:es)?|motivos?|raz(?:ão|ões)|caracter[ií]sticas?|consequ[êe]ncias?|exemplos?|import[âa]ncia|elementos?)\b/i;

/**
 * Instrução de uma questão "Complete". A IA às vezes repete nela a frase inteira, até com o {{0}}:
 * a frase já aparece embaixo, com a caixa para escrever, então a instrução repetida sai.
 */
export function blankPrompt(prompt: string, template: string): string {
  const words = (s: string) => new Set(normalizeText(s.replace(/\{\{\s*\d+\s*\}\}|_{2,}/g, ' ')).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2));
  // Partes separadas por ":" ou quebra de linha: fica só o que não é a frase da lacuna.
  const kept = prompt
    .split(/\n+|(?<=:)\s+/)
    .filter((part) => !/\{\{\s*\d+\s*\}\}|_{3,}/.test(part))
    .join(' ')
    .trim();
  const a = words(kept);
  const b = words(template);
  const same = [...a].filter((w) => b.has(w)).length;
  if (!kept || (a.size >= 3 && same / a.size >= 0.8 && same / Math.max(1, b.size) >= 0.6)) return '';
  return kept;
}

/**
 * Questão que ainda vale mostrar. As de ordenar criadas pela IA antes de 27/12/2026 não provam que a
 * ordem é única (vinham com causas e fatores): ficam guardadas, mas saem do treino. Pergunta de explicação
 * corrigida por uma palavra também sai de onde o aluno não pode se corrigir (prova e revisão). E a que tem erro
 * que dá para provar (duas respostas certas, gabarito diferente da conta) sai de todo lugar.
 */
export const isReliableQuestion = (q: Question): boolean => !(q.type === 'ordering' && q.origin === 'ai' && !q.orderBy) && !isUnfairShortAnswer(q) && !(q.origin === 'ai' && provenWrong(q));

/** Tira as questões não confiáveis, sem nunca deixar a lista vazia. */
export function reliableQuestions(qs: Question[]): Question[] {
  const ok = qs.filter(isReliableQuestion);
  return ok.length ? ok : qs;
}

/**
 * Builds a domain question from generated JSON and checks it is self-consistent: the
 * declared correct answer must be graded as correct by the same engine students use.
 */
/** "Correto: São Paulo fazia parte" embaixo da opção errada confunde: a tela já diz se acertou. */
export function withoutVerdict(feedback: string): string {
  const s = feedback.replace(/^\s*(?:(?:in)?corret[oa]|errad[oa]|cert[oa]|verdadeir[oa]|fals[oa])\s*[:.!,–—-]+\s*/i, '');
  return s ? s[0]!.toUpperCase() + s.slice(1) : feedback;
}

export function buildQuestion(q: unknown, base: { lessonId: ID | null; unitId: ID; conceptIds: ID[]; sourceRefs: SourceRef[]; /** Texto da lição, para conferir números tirados das equações dela. */ lessonText?: string }): Question {
  if (!isObj(q)) throw new Error('questão não é um objeto');
  const type = q['type'] as Question['type'];
  if (!QUESTION_TYPES.includes(type as (typeof QUESTION_TYPES)[number])) throw new Error(`tipo desconhecido: ${String(type)}`);
  const rawPrompt = prose(q['prompt'], 2000);
  const prompt = type === 'fill_blank' ? blankPrompt(rawPrompt, str(q['template'], 2000)) : rawPrompt;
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
      const fb = proses(q['optionFeedback']).map(withoutVerdict);
      const correct = (Array.isArray(q['correct']) ? q['correct'] : [q['correct']]).map(int).filter((x): x is number => x != null);
      if (options.length < 2 || options.length > 6) throw new Error('múltipla escolha precisa de 2 a 6 opções');
      if (new Set(options.map((o) => normalizeText(o))).size !== options.length) throw new Error('opções repetidas');
      if (!correct.length || correct.some((i) => i < 0 || i >= options.length)) throw new Error('índice de resposta correta inválido');
      if (sharedAnswer(`${common.context ?? ''} ${prompt}`, options, correct)) throw new Error('mais de uma opção está certa');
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
      const accepted = typeableAnswers(strs(q['accepted'], 200));
      if (!accepted.length) throw new Error('resposta curta sem respostas aceitas');
      const kw = typeableAnswers(strs(q['keywords'], 60)).filter((k) => !/[\\$]/.test(k));
      if (kw.some((k) => !hasKeyword(accepted[0]!, k))) throw new Error('palavra-chave obrigatória ausente da resposta aceita');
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
      const each = perMoleculeSlip(prompt, answer, `${common.context ?? ''}\n${common.explanation}\n${out.solution ?? ''}\n${base.lessonText ?? ''}`);
      if (each != null) throw new Error(`por molécula são ${String(each).replace('.', ',')}, e não ${answer}`);
      ideal = { type, text: String(answer).replace('.', ',') };
      break;
    }
    case 'ordering': {
      const items = strs(q['items']);
      if (items.length < 3 || items.length > 8) throw new Error('ordenação precisa de 3 a 8 itens');
      if (new Set(items.map((i) => normalizeText(i))).size !== items.length) throw new Error('itens repetidos');
      const orderBy = q['orderBy'] === 'time' || q['orderBy'] === 'size' ? q['orderBy'] : null;
      const keys = (Array.isArray(q['keys']) ? q['keys'] : []).map((k) => (typeof k === 'number' ? k : typeof k === 'string' && /^-?\d+(?:[.,]\d+)?$/.test(k.trim()) ? Number(k.trim().replace(',', '.')) : Number.NaN));
      if (!orderBy || keys.length !== items.length || keys.some((k) => !Number.isFinite(k))) throw new Error('ordenação sem ano ou valor para provar a ordem');
      if (keys.some((k, i) => i > 0 && k <= keys[i - 1]!)) throw new Error('ordenação sem ordem única');
      if (UNORDERED.test(prompt)) throw new Error('pede para ordenar coisas que não têm ordem');
      out = { ...common, type, orderBy, items: items.map((text, i) => ({ id: `s${i + 1}`, text })) };
      ideal = { type, itemIds: out.items.map((i) => i.id) };
      break;
    }
    case 'matching': {
      const pairs = (Array.isArray(q['pairs']) ? q['pairs'] : [])
        .map((p) => (Array.isArray(p) ? { left: str(p[0], 200), right: str(p[1], 200) } : isObj(p) ? { left: str(p['left'], 200), right: str(p['right'], 200) } : null))
        .filter((p): p is { left: string; right: string } => !!p && !!p.left && !!p.right);
      if (pairs.length < 2 || pairs.length > 8) throw new Error('associação precisa de 2 a 8 pares');
      if (pairs.some((p, i) => pairs.some((o, k) => k < i && (normalizeText(o.right) === normalizeText(p.right) || sameList(o.right, p.right))))) throw new Error('correspondências repetidas');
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
  // Conta errada na explicação ou na resolução: o gabarito não é confiável. Em "ache o erro" e em
  // afirmação falsa a conta errada pode ser justamente o assunto.
  if (type !== 'find_error' && !(out.type === 'true_false' && !out.answer)) {
    const sums = wrongSums(`${out.explanation}\n${out.type === 'numeric' ? (out.solution ?? '') : ''}`);
    if (sums.length) throw new Error(`conta errada na explicação: ${sums[0]}`);
  }
  // Em afirmação falsa e em "ache o erro", o fato trocado pode ser justamente o assunto.
  if (type !== 'find_error') {
    const said = out.type === 'true_false' ? (out.answer ? `${prompt}. ` : '') : out.type === 'essay' ? '' : `${expectedAnswerText(out)}. `;
    const facts = wrongFacts(`${said}${out.explanation}`);
    if (facts.length) throw new Error(`fato errado: ${facts[0]}`);
  }
  const proven = provenWrong(out);
  if (proven) throw new Error(proven);
  if (q['figure'] != null) {
    const figure = parseFigure(q['figure']);
    const wrong = figure ? figureProblem(figure, out, base.lessonText) : 'os dados da imagem não fecham';
    if (!wrong) out = { ...out, figure: figure! };
    // Sem a imagem a questão só fica se não falava dela.
    else if (mentionsFigure(out)) throw new Error(`imagem: ${wrong}`);
  } else if (asksForFigure(out)) throw new Error('manda olhar uma imagem que não existe');
  if (out.type === 'multiple_choice' && Array.isArray(q['optionFeedback']) && q['optionFeedback'].length === out.options.length) {
    const right = out.options.findIndex((o) => out.type === 'multiple_choice' && out.correctOptionIds.includes(o.id));
    if (statedVerdict(str(q['optionFeedback'][right], 500)) === false) throw new Error('o comentário da alternativa certa diz que ela está errada');
  }
  if (ideal && !grade(out, ideal).correct) throw new Error('a resposta declarada não é aceita pela correção');
  // "Como a ATP sintase gera ATP?" não se corrige procurando a palavra "rotor": o aluno compara com a resposta.
  if (isUnfairShortAnswer(out)) {
    const self = asSelfCheck(out);
    if (!self) throw new Error('pergunta aberta sem resposta para comparar');
    return self;
  }
  return out;
}

/** Applies a generated lesson: generated sections first, the original material text kept at the end. */
export function applyGeneratedLesson(lesson: Lesson, g: GeneratedLesson): Lesson {
  const original = lesson.sections.filter((s) => s.kind === 'source_text').map((s) => ({ ...s, title: s.title?.replace(/^Do material/, 'Texto original do material') }));
  return { ...lesson, sections: [...g.sections, ...original], conceptIds: g.conceptIds, status: 'ready', origin: 'ai' };
}

// ── Tutor ────────────────────────────────────────────────────────────────────

/** Uma ida e volta com o tutor: a pergunta do aluno (sem valor na primeira explicação) e a resposta. */
export interface TutorTurn {
  q?: string;
  a: string;
}

/** Turnos anteriores que vão junto: o bastante para dar sequência sem gastar a cota à toa. */
const TUTOR_HISTORY = 4;

/**
 * Tutor. Sem `followUp`, explica o erro. Com `followUp`, a conversa vai como conversa de verdade (cada
 * fala numa mensagem) e a instrução passa a ser responder à pergunta. Antes tudo ia num texto só, cortado
 * em 600 caracteres: a explicação anterior enchia o espaço, a pergunta nova ficava de fora e a IA repetia a explicação.
 */
export function buildTutorRequest(opts: { q: Question; given: string; feedback: string[]; sourceExcerpt?: string; history?: TutorTurn[]; followUp?: string }): AiRequest {
  const { q } = opts;
  const statement = q.type === 'fill_blank' ? `${q.prompt}\n${blankTemplateToMarkdown(q.template, q.blanks.length, '____')}` : q.prompt;
  const content = `QUESTÃO:
${q.context ? q.context + '\n\n' : ''}${statement}${q.figure ? `\nIMAGEM QUE O ESTUDANTE VÊ: ${describeFigure(q.figure)}` : ''}
${q.type === 'multiple_choice' ? 'OPÇÕES (na tela elas aparecem em outra ordem):\n' + q.options.map((o) => `- ${o.text}`).join('\n') : ''}

RESPOSTA DO ESTUDANTE: ${opts.given || '(em branco)'}
RESPOSTA ESPERADA: ${expectedAnswerText(q)}
${q.explanation ? 'EXPLICAÇÃO CADASTRADA: ' + q.explanation : ''}
${opts.feedback.length ? 'OBSERVAÇÕES DA CORREÇÃO: ' + opts.feedback.join(' ') : ''}
${opts.sourceExcerpt ? `\nTRECHO DO MATERIAL:\n"""\n${opts.sourceExcerpt.slice(0, 3000)}\n"""` : ''}`.trim();
  const style = 'Escreva em português do Brasil. Fale das opções pelo texto delas, nunca por letra ou número (A, B, 1ª...). Markdown simples, sem HTML; toda conta entre $...$ (nunca use \\[ \\] nem \\( \\)).';
  const followUp = opts.followUp?.trim().slice(0, 600);
  if (!followUp) {
    return {
      system:
        'Você é um tutor paciente. Explique em até 180 palavras por que a resposta do estudante não está correta, qual é o raciocínio esperado (passo a passo, se houver cálculo) e uma dica para lembrar. Não basta dizer qual é a resposta certa: mostre como chegar nela e onde o estudante provavelmente se enganou. ' +
        `${opts.sourceExcerpt ? 'Baseie-se no trecho do material; se precisar ir além dele, diga isso.' : 'Não há material: não cite página, livro ou "o material".'} Não repita o enunciado. ${style}`,
      messages: [{ role: 'user', content }],
      maxTokens: 1500,
      temperature: 0.3,
    };
  }
  const history = (opts.history ?? []).slice(-TUTOR_HISTORY);
  const messages: AiRequest['messages'] = [{ role: 'user', content: `${content}\n\n${history.length ? 'Explique o meu erro.' : `Minha pergunta: ${followUp}`}` }];
  history.forEach((turn, i) => {
    // A primeira explicação responde à mensagem de abertura; as seguintes têm a pergunta do aluno antes.
    if (i > 0) messages.push({ role: 'user', content: (turn.q ?? 'Explique de novo.').slice(0, 600) });
    messages.push({ role: 'assistant', content: turn.a.slice(0, 1500) });
  });
  if (history.length) messages.push({ role: 'user', content: `Minha pergunta agora: ${followUp}` });
  return {
    system:
      'Você é um tutor paciente conversando com um estudante sobre uma questão que ele errou. Responda à ÚLTIMA pergunta dele, logo na primeira frase, em até 200 palavras. ' +
      'Se ele pedir outro jeito de resolver (por exemplo, por Bhaskara, por fatoração ou com um desenho), resolva a questão por esse jeito, com todas as contas. Se pedir um exemplo, dê um exemplo novo. ' +
      `Não repita a explicação que já foi dada: ele já leu e continua com dúvida. Se a pergunta não for sobre a matéria, diga isso com gentileza e volte para a questão. ${style}`,
    messages,
    maxTokens: 1800,
    temperature: 0.4,
  };
}

export function connectivityRequest(): AiRequest {
  // Reasoning models (gpt-oss, qwen3…) spend tokens thinking before the answer: 10 tokens cut the reply.
  return { messages: [{ role: 'user', content: 'Responda apenas com a palavra: ok' }], maxTokens: 512, temperature: 0 };
}
