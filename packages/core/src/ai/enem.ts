import type { AiRequest } from './types';
import { cleanMd } from './generate';
import { optionNumber, sameValueOptions, sharedAnswer, subjectFacts, twoAcceptedForms, unverifiableSource, wrongFacts, wrongSums } from './checks';

// ── Correção de redação no estilo ENEM ───────────────────────────────────────
// As 5 competências oficiais, cada uma de 0 a 200 em degraus de 40. A nota é uma estimativa da IA,
// não a correção oficial: o app sempre diz isso ao estudante.

export const ENEM_COMPETENCIES = [
  'Domínio da norma padrão da língua portuguesa',
  'Compreensão da proposta e aplicação de conceitos de várias áreas para desenvolver o tema no texto dissertativo-argumentativo',
  'Seleção, relação, organização e interpretação de informações, fatos, opiniões e argumentos em defesa de um ponto de vista',
  'Conhecimento dos mecanismos linguísticos necessários para a construção da argumentação (coesão)',
  'Proposta de intervenção para o problema abordado, respeitando os direitos humanos',
] as const;

export interface EssayCompetency { score: number; comment: string; improve: string }
export interface EssayGrade {
  total: number;
  competencies: EssayCompetency[]; // sempre 5, na ordem oficial
  summary: string;
  strengths: string[];
  zeroReason: string | null; // fuga ao tema, texto curto demais etc.
}

export const ESSAY_MIN_WORDS = 80;
export const ESSAY_MAX_CHARS = 6000;
export const countWords = (s: string) => (s.trim().match(/\S+/g) ?? []).length;

/** Uma linha da folha do ENEM leva umas 11 palavras escritas à mão. */
const WORDS_PER_LINE = 11;
/** Linhas que o texto ocuparia na folha oficial. Quem conta é o app: a IA já confundiu parágrafo com linha e deu zero. */
export const essayLines = (s: string) =>
  s.split(/\n+/).reduce((n, p) => n + Math.ceil(countWords(p) / WORDS_PER_LINE), 0);
const ESSAY_MIN_LINES = 7;

export function buildEssayRequest(theme: string, essay: string): AiRequest {
  const lines = essayLines(essay.trim().slice(0, ESSAY_MAX_CHARS));
  const system = [
    'Você é um corretor experiente da redação do ENEM. Corrija com rigor e justiça, como a banca, nas 5 competências oficiais.',
    'Cada competência vale 0, 40, 80, 120, 160 ou 200. Seja específico: cite trechos curtos da própria redação ao comentar.',
    'A nota só é zero se o texto inteiro fugir do tema ou não for dissertativo-argumentativo: explique em "zero_reason". Texto fraco, incompleto ou que só tangencia o tema recebe nota baixa nas competências, não zero.',
    lines >= ESSAY_MIN_LINES
      ? `O aplicativo já contou o tamanho: ${lines} linhas na folha do ENEM, acima do mínimo de 7. As quebras de linha do texto são parágrafos, não linhas. Nunca dê zero nem tire pontos pelo tamanho.`
      : `O aplicativo já contou o tamanho: ${lines} linhas na folha do ENEM, abaixo do mínimo de 7. Diga em "zero_reason" que faltam linhas.`,
    'Escreva em português do Brasil, de forma direta e encorajadora, para um estudante do ensino médio.',
    'Responda apenas com um objeto JSON válido, sem texto antes ou depois.',
  ].join('\n');
  const user = `TEMA: ${theme.trim().slice(0, 300) || '(o estudante não informou o tema: deduza pelo texto e avalie a coerência)'}

REDAÇÃO:
"""
${essay.trim().slice(0, ESSAY_MAX_CHARS)}
"""

Competências:
${ENEM_COMPETENCIES.map((c, i) => `C${i + 1}: ${c}`).join('\n')}

Gere um JSON com este formato:
{
  "competencies": [ { "score": 0-200, "comment": "o que está bom ou ruim, com trecho", "improve": "o que fazer para subir a nota" } ],
  "summary": "2 ou 3 frases com a avaliação geral",
  "strengths": ["ponto forte 1", "ponto forte 2"],
  "zero_reason": null
}
Exatamente 5 itens em "competencies", na ordem C1 a C5.`;
  return { system, messages: [{ role: 'user', content: user }], maxTokens: 2500, temperature: 0, json: true };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max: number) => (typeof v === 'string' ? cleanMd(v).replace(/\s+/g, ' ').trim().slice(0, max) : '');
const step = (n: unknown) => {
  const x = Number(n);
  if (!Number.isFinite(x)) return 0;
  return Math.max(0, Math.min(200, Math.round(x / 40) * 40));
};

/** Zero "por ter menos de 7 linhas", em qualquer um dos três idiomas do app. */
const LENGTH_ZERO = /linhas?\b|\blines?\b|l[íi]neas?\b|curt[oa]\b|\bshort\b|\bcort[oa]\b|tamanho|extens[ãa]o|length|longitud|quantidade de palavras/i;
const OTHER_ZERO = /tema|topic|theme|assunto|dissertativ|argumentativ|g[êe]nero|essay type|c[óo]pia|copied|copiad/i;

/** `lines`: linhas contadas pelo app. Com 7 ou mais, zero por tamanho não vale. */
export function parseEssayGrade(raw: unknown, lines = 0): EssayGrade {
  if (!isObj(raw) || !Array.isArray(raw.competencies) || raw.competencies.length < 5) throw new Error('A correção veio incompleta.');
  let zeroReason = text(raw.zero_reason, 300).replace(/^(?:null|nenhum|none|ninguno|n[ãa]o)\.?$/i, '') || null;
  if (zeroReason && lines >= ESSAY_MIN_LINES && LENGTH_ZERO.test(zeroReason) && !OTHER_ZERO.test(zeroReason)) {
    // Sem as notas das competências não há o que mostrar: a correção é pedida de novo.
    if (!raw.competencies.some((c) => isObj(c) && step(c.score) > 0)) throw new Error('A correção deu zero pelo tamanho, mas o texto tem linhas suficientes.');
    zeroReason = null;
  }
  const competencies = raw.competencies.slice(0, 5).map((c) => {
    const o = isObj(c) ? c : {};
    return { score: zeroReason ? 0 : step(o.score), comment: text(o.comment, 600), improve: text(o.improve, 400) };
  });
  return {
    total: competencies.reduce((a, c) => a + c.score, 0),
    competencies,
    summary: text(raw.summary, 600),
    strengths: Array.isArray(raw.strengths) ? raw.strengths.map((s) => text(s, 200)).filter(Boolean).slice(0, 4) : [],
    zeroReason,
  };
}

// ── Simulado no estilo ENEM ──────────────────────────────────────────────────
// Questões de múltipla escolha (A a E) por área, geradas pela IA num pedido por área.

export type EnemArea = 'linguagens' | 'humanas' | 'natureza' | 'matematica';
export const ENEM_AREAS: { id: EnemArea; label: string; subjects: string }[] = [
  { id: 'linguagens', label: 'Linguagens', subjects: 'português (interpretação de texto, gramática em uso), literatura, artes e inglês' },
  { id: 'humanas', label: 'Ciências Humanas', subjects: 'história do Brasil e geral, geografia, filosofia e sociologia' },
  { id: 'natureza', label: 'Ciências da Natureza', subjects: 'biologia, química e física' },
  { id: 'matematica', label: 'Matemática', subjects: 'matemática e suas tecnologias (razão e proporção, porcentagem, estatística, geometria, funções)' },
];

export interface EnemQuestion { area: EnemArea; topic: string; text: string; options: string[]; correct: number; explanation: string }

/** Erro que as duas IAs já cometeram juntas: parar um nível antes na cadeia alimentar. */
const COUNT_STEPS = 'Em conta com etapas (níveis tróficos, juros, meias-vidas, porcentagens seguidas), escreva cada etapa e confira quantas são. Na cadeia alimentar: produtor → consumidor primário (1ª transferência) → consumidor secundário (2ª transferência) → terciário (3ª).';

export function buildEnemQuestionsRequest(area: EnemArea, count: number, seed: string): AiRequest {
  const a = ENEM_AREAS.find((x) => x.id === area)!;
  const system = [
    'Você é um professor que elabora questões inéditas no estilo do ENEM: contextualizadas, com texto-base curto (situação real, trecho, dado ou gráfico descrito em palavras) e um comando claro.',
    'Cada questão tem 5 alternativas (A a E), só UMA correta, e distratores plausíveis. Conteúdo correto e de acordo com a matriz do ENEM.',
    'Antes de escrever as alternativas, resolva a questão passo a passo e confira cada conta. A resposta que você achou tem que ser uma das alternativas; se não for, corrija as alternativas.',
    'Escreva você mesmo o texto-base, com pessoas e lugares fictícios. NUNCA cite dados, pesquisas ou relatórios de instituições de verdade, nem trechos, poemas ou frases de autores de verdade: você não tem como consultar a fonte.',
    ...subjectFacts(`${a.subjects}${area === 'natureza' ? ', fotossíntese' : ''}`).map((f) => `FATOS CERTOS (não contradiga): ${f}`),
    'Pergunte só fatos consolidados dos livros didáticos. Em gramática, não use construções em que mais de uma forma é aceita.',
    'As alternativas respondem exatamente ao que o comando pergunta (se pergunta qual corrente literária, todas são correntes literárias). Nunca duas com o mesmo valor escrito de outro jeito (25π e 78,5). Em dados com unidade, ponha a unidade nas alternativas.',
    'Evite pergunta de opinião ("qual foi o mais importante", "qual princípio deveria"), a não ser que o texto-base decida a resposta sozinho.',
    COUNT_STEPS,
    'Escreva em português do Brasil. Toda conta ou fórmula em LaTeX entre $...$.',
    'Responda apenas com um objeto JSON válido, sem texto antes ou depois.',
  ].join('\n');
  const user = `ÁREA: ${a.label} (${a.subjects})
QUANTIDADE: ${count} questões, cada uma de um assunto diferente.
VARIAÇÃO: ${seed}

Gere um JSON com este formato:
{ "questions": [ { "topic": "assunto curto", "text": "texto-base e comando", "options": ["A", "B", "C", "D", "E"], "correct": 0-4, "explanation": "por que a correta está certa (2 ou 3 frases)" } ] }`;
  return { system, messages: [{ role: 'user', content: user }], maxTokens: 900 * count, temperature: 0.7, json: true };
}

export function parseEnemQuestions(raw: unknown, area: EnemArea): EnemQuestion[] {
  if (!isObj(raw) || !Array.isArray(raw.questions)) throw new Error('As questões vieram em formato inválido.');
  const out: EnemQuestion[] = [];
  for (const q of raw.questions) {
    if (!isObj(q) || !Array.isArray(q.options)) continue;
    const options = q.options.map((o) => (typeof o === 'string' ? o.replace(/^\s*\(?[A-Ea-e][).:-]\s+/, '').trim().slice(0, 600) : '')).filter(Boolean);
    const correct = Number(q.correct);
    const body = typeof q.text === 'string' ? q.text.trim().slice(0, 2500) : '';
    if (options.length !== 5 || !Number.isInteger(correct) || correct < 0 || correct > 4 || body.length < 20) continue;
    if (new Set(options.map((o) => o.toLowerCase())).size !== 5) continue;
    out.push({ area, topic: text(q.topic, 80), text: body, options, correct, explanation: typeof q.explanation === 'string' ? q.explanation.trim().slice(0, 800) : '' });
  }
  if (!out.length) throw new Error('A IA não devolveu nenhuma questão válida.');
  return out;
}

/**
 * Defeitos que dá para ver sem outro pedido à IA: conta da explicação que não fecha, explicação que
 * aponta outra alternativa e citação de fonte que a IA não consultou. Lista vazia = nada encontrado
 * (não quer dizer que o gabarito está certo: para isso existe a segunda conferência).
 */
export function enemProblems(q: EnemQuestion): string[] {
  const p: string[] = [];
  const sums = wrongSums(q.explanation);
  if (sums.length) p.push(`conta errada na explicação: ${sums[0]}`);
  const letters = [...q.explanation.matchAll(/(?:alternativa|letra|op[çc][ãa]o)\s+(?:correta\s+(?:é|e)\s+(?:a\s+)?)?\(?([A-E])\)?(?![\p{L}\d])/gu)].map((m) => m[1]!);
  if (letters.length === 1 && 'ABCDE'.indexOf(letters[0]!) !== q.correct) p.push('a explicação aponta outra alternativa');
  // Alternativas em número: a explicação chega num valor que é de outra alternativa e não cita o do gabarito.
  const values = q.options.map(optionNumber);
  if (values.every((v) => v != null)) {
    const said = [...q.explanation.replace(/\{,\}/g, ',').matchAll(/-?\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(',', '.')));
    const last = said.at(-1);
    if (last != null && !said.some((v) => Math.abs(v - values[q.correct]!) < 1e-9) && values.some((v, i) => i !== q.correct && Math.abs(v! - last) < 1e-9)) p.push('a explicação chega em outra alternativa');
  }
  if (sameValueOptions(q.options)) p.push('duas alternativas têm o mesmo valor');
  else if (sharedAnswer(q.text, q.options, [q.correct])) p.push('mais de uma alternativa está certa');
  if (twoAcceptedForms(`${q.topic} ${q.text}`)) p.push('a gramática aceita mais de uma forma');
  const facts = wrongFacts(`${q.options[q.correct]}. ${q.explanation}`);
  if (facts.length) p.push(`fato errado: ${facts[0]}`);
  const source = unverifiableSource(q.text);
  if (source) p.push(`cita uma fonte que a IA não consultou: ${source}`);
  return p;
}

// ── Segunda conferência ──────────────────────────────────────────────────────
// A IA resolve as questões de novo, sem ver o gabarito nem a explicação e com as alternativas em outra
// ordem. Só entra no simulado a questão em que as duas respostas batem.

/** Quantas questões vão em cada pedido de conferência (duas áreas por pedido: 6 pedidos por simulado, não 8). */
export const ENEM_CHECK_BATCH = 12;

export interface EnemCheck {
  request: AiRequest;
  /** Para cada questão, a ordem em que as alternativas foram mostradas (posição → índice original). */
  orders: number[][];
}

export function buildEnemCheckRequest(questions: EnemQuestion[], rng: () => number = Math.random): EnemCheck {
  const orders = questions.map((q) => {
    const order = q.options.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    return order;
  });
  const system = [
    'Você confere provas. Resolva cada questão do zero, com calma: faça as contas passo a passo e confira cada fato antes de escolher.',
    'Não suponha que as questões estão certas. Se nenhuma alternativa for exatamente a resposta, ou se mais de uma puder ser aceita, responda "X".',
    'Olhe as cinco alternativas uma por uma e liste em "fits" a letra de TODAS que um professor poderia aceitar, inclusive a mesma resposta escrita de outro jeito. Se a pergunta pede uma coisa e as alternativas são de outro tipo, responda "X".',
    COUNT_STEPS,
    'Casos que já passaram errado: classificação de clima (Af equatorial, Am de monção, Aw tropical), concordância que aceita duas formas ("a maioria dos alunos chegou" ou "chegaram") e outros casos em que dois professores marcariam letras diferentes. Neles, responda "X".',
    'Use só o que o enunciado diz. Se a resposta depender de um dado que ele não traz (como a estação seca, para escolher o clima), falta dado. Constante de uso comum, como g = 10 m/s², pode ser usada.',
    'Se o enunciado tiver erro de conteúdo, faltar dado para resolver ou citar obra, autor ou estatística que você não reconhece com certeza, responda "X" e diga em "problem".',
    'Responda apenas com um objeto JSON válido, sem texto antes ou depois.',
  ].join('\n');
  const list = questions
    .map((q, n) => `QUESTÃO ${n + 1}\n${q.text}\n${orders[n]!.map((k, i) => `${'ABCDE'[i]}) ${q.options[k]}`).join('\n')}`)
    .join('\n\n');
  const user = `${list}

Responda neste formato, com um item por questão, na ordem:
{ "answers": [ { "n": 1, "work": "resolução em uma ou duas linhas, com a conta", "fits": ["B"], "answer": "A|B|C|D|E|X", "problem": null } ] }`;
  return {
    orders,
    request: { system, messages: [{ role: 'user', content: user }], maxTokens: Math.min(8000, 1500 + 550 * questions.length), temperature: 0.1, json: true },
  };
}

/** Questões que passaram: a letra achada na conferência é a do gabarito e nenhum problema foi apontado. */
export function parseEnemCheck(raw: unknown, questions: EnemQuestion[], orders: number[][]): EnemQuestion[] {
  if (!isObj(raw) || !Array.isArray(raw.answers)) throw new Error('A conferência veio em formato inválido.');
  const found = new Map<number, number | null>();
  for (const a of raw.answers) {
    if (!isObj(a)) continue;
    const n = Number(a.n);
    const letter = typeof a.answer === 'string' ? a.answer.trim().toUpperCase().replace(/[).]$/, '') : '';
    const problem = typeof a.problem === 'string' && a.problem.trim() && !/^(?:null|nenhum[a]?|n[ãa]o|-)\.?$/i.test(a.problem.trim());
    if (!Number.isInteger(n) || n < 1 || n > questions.length) continue;
    const pos = letter.length === 1 ? 'ABCDE'.indexOf(letter) : -1;
    // Duas respostas para a mesma questão que não batem: não confia em nenhuma.
    // Mais de uma alternativa aceitável: a questão tem duas respostas.
    const several = Array.isArray(a.fits) && new Set(a.fits.map((x) => String(x).trim().toUpperCase()[0]).filter((x) => x && 'ABCDE'.includes(x))).size > 1;
    const value = pos < 0 || problem || several ? null : (orders[n - 1]![pos] ?? null);
    found.set(n, found.has(n) && found.get(n) !== value ? null : value);
  }
  return questions.filter((q, i) => found.get(i + 1) === q.correct);
}

/** Quantas vezes algo foi usado nos últimos 7 dias (limite semanal do plano grátis). */
export function usesInLastWeek(dates: string[], now = new Date()): number {
  const since = now.getTime() - 7 * 86_400_000;
  return dates.filter((d) => Date.parse(d) > since).length;
}
