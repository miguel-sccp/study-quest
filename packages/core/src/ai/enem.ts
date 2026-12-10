import type { AiRequest } from './types';
import { cleanMd } from './generate';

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

export function buildEssayRequest(theme: string, essay: string): AiRequest {
  const system = [
    'Você é um corretor experiente da redação do ENEM. Corrija com rigor e justiça, como a banca, nas 5 competências oficiais.',
    'Cada competência vale 0, 40, 80, 120, 160 ou 200. Seja específico: cite trechos curtos da própria redação ao comentar.',
    'Se o texto fugir totalmente do tema, não for dissertativo-argumentativo ou tiver menos de 7 linhas, a nota é zero: explique em "zero_reason".',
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
  return { system, messages: [{ role: 'user', content: user }], maxTokens: 2500, temperature: 0.2, json: true };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max: number) => (typeof v === 'string' ? cleanMd(v).replace(/\s+/g, ' ').trim().slice(0, max) : '');
const step = (n: unknown) => {
  const x = Number(n);
  if (!Number.isFinite(x)) return 0;
  return Math.max(0, Math.min(200, Math.round(x / 40) * 40));
};

export function parseEssayGrade(raw: unknown): EssayGrade {
  if (!isObj(raw) || !Array.isArray(raw.competencies) || raw.competencies.length < 5) throw new Error('A correção veio incompleta.');
  const zeroReason = text(raw.zero_reason, 300) || null;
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

export function buildEnemQuestionsRequest(area: EnemArea, count: number, seed: string): AiRequest {
  const a = ENEM_AREAS.find((x) => x.id === area)!;
  const system = [
    'Você é um professor que elabora questões inéditas no estilo do ENEM: contextualizadas, com texto-base curto (situação real, trecho, dado ou gráfico descrito em palavras) e um comando claro.',
    'Cada questão tem 5 alternativas (A a E), só UMA correta, e distratores plausíveis. Conteúdo correto e de acordo com a matriz do ENEM.',
    'Escreva em português do Brasil. Fórmulas em LaTeX entre $...$.',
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

/** Quantas vezes algo foi usado nos últimos 7 dias (limite semanal do plano grátis). */
export function usesInLastWeek(dates: string[], now = new Date()): number {
  const since = now.getTime() - 7 * 86_400_000;
  return dates.filter((d) => Date.parse(d) > since).length;
}
