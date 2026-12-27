import { cleanMd } from './generate';
import { sharedAnswer, subjectFacts, wrongFacts } from './checks';
import { tidyMath } from './mathText';
import type { AiRequest } from './types';
import { TOPIC_MAX_CHARS, type TopicLevel } from './topic';

// ── "Deixa a IA decidir": teste rápido de nível antes de montar a trilha ─────
// Um pedido de IA gera ~5 questões de múltipla escolha, da mais fácil à mais difícil. O aluno responde
// no assistente e o nível sai da quantidade de acertos (sem IA).

export const PLACEMENT_QUESTIONS = 5;

export interface PlacementInput {
  subject: string;
  topic: string;
  focus?: string;
}

export interface PlacementQuestion {
  prompt: string;
  options: string[];
  /** Índice (a partir de 0) da alternativa correta em `options`. */
  correctIndex: number;
  /** 1 (fácil) a 5 (difícil). */
  difficulty: number;
}

export function buildPlacementRequest(input: PlacementInput): AiRequest {
  const system = [
    'Você é um professor experiente do ensino brasileiro que faz testes rápidos de nivelamento.',
    `Crie exatamente ${PLACEMENT_QUESTIONS} questões curtas de múltipla escolha sobre o tema, com "difficulty" 1, 2, 3, 4 e 5, nesta ordem: 1 = definição básica; 2 = aplicação direta; 3 = juntar duas ideias ou fazer uma conta com mais de um passo; 4 = questão de ENEM; 5 = vestibular concorrido, com uma pegadinha de verdade.`,
    'As de nível 3 a 5 não podem ser resolvidas só por decorar a definição.',
    'Cada questão tem 4 alternativas curtas e só uma correta. Confira cada conta e cada resposta antes de responder. Varie a posição da alternativa correta.',
    'Nenhuma outra alternativa pode ser aceita por um professor: nem a mesma resposta escrita de outro jeito, nem uma que valha em certas condições que o enunciado não diz.',
    ...subjectFacts(`${input.subject} ${input.topic}`).map((f) => `FATOS CERTOS (não contradiga): ${f}`),
    'Escreva em português do Brasil. Prefira contas em texto simples (ex.: x² + 2x = 0); se precisar de fórmula, use $...$. Sem HTML, sem links, sem imagens.',
    'Se o tema for só letras aleatórias, figurinhas ou algo que não dá para estudar, responda apenas {"valid": false}. Erro de digitação ou tema incomum, mas que faz sentido, é válido.',
    'Responda apenas com um objeto JSON válido, sem texto antes ou depois.',
  ].join('\n');
  const user = `MATÉRIA: ${input.subject.slice(0, 80)}
TEMA: ${input.topic.slice(0, TOPIC_MAX_CHARS)}${input.focus?.trim() ? `\nFOCO DO ESTUDANTE: ${input.focus.trim().slice(0, 300)}` : ''}

Gere um JSON com este formato:
{
  "questions": [
    { "prompt": "enunciado curto", "options": ["alternativa", "alternativa", "alternativa", "alternativa"], "correct": 0, "difficulty": 1-5 }
  ]
}
"correct" é o índice (começando em 0) da alternativa correta.`;
  return { system, messages: [{ role: 'user', content: user }], maxTokens: 1500, temperature: 0.3, json: true };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max: number): string =>
  typeof v === 'string' || typeof v === 'number' ? tidyMath(cleanMd(String(v)).replace(/\s+/g, ' ').trim().slice(0, max)) : '';
/** Tem pelo menos uma letra ou um número (de qualquer língua). */
const hasContent = (s: string) => /[\p{L}\p{N}]/u.test(s);
/** Tira "A)", "b.", "(c)" do começo de uma alternativa. */
const stripLetter = (s: string) => s.replace(/^\(?[a-eA-E][).:-](\s+|$)/, '').trim();

function correctIndexOf(v: unknown, options: string[], rawOptions: string[]): number {
  if (typeof v === 'number' && Number.isInteger(v)) return v;
  if (typeof v === 'string') {
    const s = v.trim();
    if (/^\d+$/.test(s)) return Number(s);
    if (/^[a-eA-E]\)?$/.test(s)) return s.toLowerCase().charCodeAt(0) - 97;
    const i = options.findIndex((o) => o.toLowerCase() === stripLetter(s).toLowerCase());
    if (i >= 0) return i;
    return rawOptions.findIndex((o) => o.toLowerCase() === s.toLowerCase());
  }
  return -1;
}

/**
 * Valida a resposta da IA. Questões com alternativas repetidas, sem resposta certa válida ou com
 * menos de 2 alternativas são descartadas. Com `rng`, as alternativas são embaralhadas (a IA costuma
 * pôr a certa sempre na mesma letra).
 */
export function parsePlacementTest(raw: unknown, opts: { rng?: () => number } = {}): PlacementQuestion[] {
  if (!isObj(raw)) throw new Error('A resposta não é um objeto JSON.');
  const list = Array.isArray(raw['questions']) ? raw['questions'] : [];
  const out: PlacementQuestion[] = [];
  for (const q of list) {
    if (!isObj(q)) continue;
    const prompt = text(q['prompt'], 500);
    // Enunciado sem nenhuma letra ou número (vazio, só "?", só símbolos) não dá para responder.
    if (!hasContent(prompt)) continue;
    const rawOptions = (Array.isArray(q['options']) ? q['options'] : []).map((o) => text(o, 200)).filter(Boolean);
    const options = rawOptions.map(stripLetter);
    // Alternativa vazia (ex.: só "A)"): a questão sai inteira, porque a letra da certa pode ter mudado.
    if (!options.every(hasContent)) continue;
    if (options.length < 2 || options.length > 6) continue;
    if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) continue;
    const correctIndex = correctIndexOf(q['correct'] ?? q['answer'], options, rawOptions);
    if (correctIndex < 0 || correctIndex >= options.length) continue;
    if (sharedAnswer(prompt, options, [correctIndex]) || wrongFacts(options[correctIndex]!).length) continue;
    const d = Number(q['difficulty']);
    out.push({ prompt, options, correctIndex, difficulty: Number.isFinite(d) ? Math.min(5, Math.max(1, Math.round(d))) : out.length + 1 });
  }
  if (out.length < 3) throw new Error('A IA não montou questões suficientes para o teste de nível.');
  const picked = out.slice(0, PLACEMENT_QUESTIONS).map((q, i) => ({ q, i }));
  // Da mais fácil à mais difícil (ordem da IA como desempate).
  picked.sort((a, b) => a.q.difficulty - b.q.difficulty || a.i - b.i);
  return picked.map(({ q }) => (opts.rng ? shuffleOptions(q, opts.rng) : q));
}

function shuffleOptions(q: PlacementQuestion, rng: () => number): PlacementQuestion {
  const order = q.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return { ...q, options: order.map((i) => q.options[i]!), correctIndex: order.indexOf(q.correctIndex) };
}

/** Conta os acertos; resposta ausente (null/undefined) conta como erro. */
export function placementScore(questions: PlacementQuestion[], answers: (number | null | undefined)[]): number {
  return questions.reduce((s, q, i) => s + (answers[i] === q.correctIndex ? 1 : 0), 0);
}

/**
 * Nível a partir dos acertos. Com 5 questões: 0–1 → iniciante, 2–3 → avançado, 4–5 → super avançado.
 * Com outro total, as mesmas proporções (menos de 40%, menos de 80%, 80% ou mais).
 */
export function placementLevel(correct: number, total: number = PLACEMENT_QUESTIONS): TopicLevel {
  if (total <= 0) return 'beginner';
  const r = Math.max(0, correct) / total;
  if (r < 0.4) return 'beginner';
  if (r < 0.8) return 'advanced';
  return 'expert';
}

/**
 * Nível pelo que a pessoa acertou, não só por quantas: quem acerta só as fáceis e diz "não sei" nas
 * outras começa como iniciante. Avançado pede ao menos uma questão média ou difícil certa, e super
 * avançado pede uma das duas mais difíceis.
 */
export function placementResult(questions: PlacementQuestion[], answers: (number | null | undefined)[]): TopicLevel {
  const right = questions.filter((q, i) => answers[i] === q.correctIndex);
  const level = placementLevel(right.length, questions.length);
  const hardest = Math.max(...right.map((q) => q.difficulty), 0);
  if (level === 'expert') return hardest >= 4 ? 'expert' : hardest >= 3 ? 'advanced' : 'beginner';
  if (level === 'advanced') return hardest >= 3 ? 'advanced' : 'beginner';
  return level;
}
