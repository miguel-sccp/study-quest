import type { Lesson, Level5, Unit } from '../domain/types';
import type { TrackTree } from '../storage/repo';
import { newId } from '../util/id';
import type { AiRequest } from './types';
import { cleanMd } from './generate';

// ── Estudar por matéria e tema (sem material e sem turma) ───────────────────
// A IA monta o sumário da trilha (unidades e lições com um objetivo cada). O conteúdo de cada lição
// é gerado depois, quando o estudante abre a lição, no mesmo formato das lições de material.

// 'basic' e 'intermediate' não aparecem mais para escolher (desde a 0.2.3 são iniciante, avançado e
// super avançado), mas continuam válidos para as trilhas já salvas com eles.
export type TopicLevel = 'beginner' | 'basic' | 'intermediate' | 'advanced' | 'expert';
export type TopicSize = 'short' | 'full';

export const TOPIC_LEVEL_LABEL: Record<TopicLevel, string> = {
  beginner: 'iniciante',
  basic: 'básico',
  intermediate: 'intermediário',
  advanced: 'avançado',
  expert: 'super avançado',
};

/** Níveis oferecidos ao montar uma trilha nova. */
export const TOPIC_LEVELS_OFFERED: TopicLevel[] = ['beginner', 'advanced', 'expert'];

export interface TopicInput {
  subject: string;
  topic: string;
  level: TopicLevel;
  size: TopicSize;
  /** O que o estudante quer focar (ex.: "fórmula de Bhaskara para o ENEM"). */
  focus?: string;
}

export interface TopicOutlineLesson {
  title: string;
  goal: string;
  estMinutes: number;
  /** Nomes, fatos e ideias que a lição tem que citar. */
  must?: string[];
}
export interface TopicOutlineUnit {
  title: string;
  summary: string;
  difficulty: Level5;
  lessons: TopicOutlineLesson[];
}
export interface TopicOutline {
  title: string;
  units: TopicOutlineUnit[];
  /** A IA não reconheceu um tema de estudo: motivo curto (e nenhuma unidade). */
  invalid?: string;
}

/** A trilha "Rápida" promete até 1 hora: a tela soma 25% de revisão, então as lições cabem em 48 min. */
export const SHORT_TRACK_MINUTES = 48;
/** Tamanho máximo do tema digitado (o mesmo no campo da tela e no pedido à IA). */
export const TOPIC_MAX_CHARS = 200;

const SIZES: Record<TopicSize, { units: [number, number]; lessons: [number, number] }> = {
  short: { units: [1, 2], lessons: [2, 3] },
  full: { units: [2, 4], lessons: [2, 4] },
};

export function buildTopicOutlineRequest(input: TopicInput): AiRequest {
  const sz = SIZES[input.size];
  const system = [
    'Você é um professor experiente do ensino brasileiro que planeja trilhas de estudo curtas e bem ordenadas.',
    'Monte o sumário de uma trilha para um estudante de nível ' + TOPIC_LEVEL_LABEL[input.level] + ', do mais simples ao mais difícil, sem pular pré-requisitos.',
    'Iniciante: comece do zero. Avançado: revise rápido o básico e aprofunde. Super avançado: só relembre o essencial e vá para aplicações e questões difíceis de vestibulares concorridos.',
    'Cada lição trata de uma ideia só e cabe em 10 a 20 minutos. Use conteúdo correto e consolidado (como nos livros didáticos, BNCC, ENEM e vestibulares quando fizer sentido).',
    'Para cada lição, liste em "must" de 3 a 6 nomes, fatos, fórmulas ou conceitos que não podem faltar nela (2 a 4 palavras cada), como nos livros didáticos.',
    'Se o tema for só letras aleatórias, figurinhas ou algo que não dá para estudar, responda apenas {"valid": false, "reason": "motivo curto"}. Erro de digitação ou tema incomum, mas que faz sentido, é válido.',
    'Responda apenas com um objeto JSON válido, sem texto antes ou depois.',
  ].join('\n');
  const user = `MATÉRIA: ${input.subject.slice(0, 80)}
TEMA: ${input.topic.slice(0, TOPIC_MAX_CHARS)}
NÍVEL: ${TOPIC_LEVEL_LABEL[input.level]}${input.focus?.trim() ? `\nFOCO DO ESTUDANTE: ${input.focus.trim().slice(0, 300)}` : ''}

Gere um JSON com este formato:
{
  "title": "nome curto da trilha (até 60 caracteres)",
  "units": [
    { "title": "nome da unidade", "summary": "1 frase sobre a unidade", "difficulty": 1-5,
      "lessons": [ { "title": "nome da lição", "goal": "o que o estudante vai saber fazer ao final (1 ou 2 frases simples, como se fala; sem começar com Compreender, Identificar ou Reconhecer)", "minutes": 10-20, "must": ["..."] } ] }
  ]
}
De ${sz.units[0]} a ${sz.units[1]} unidades, cada uma com ${sz.lessons[0]} a ${sz.lessons[1]} lições${input.size === 'short' ? ` (no máximo 4 lições no total, somando até ${SHORT_TRACK_MINUTES} minutos)` : ''}. Títulos em português, sem numeração.`;
  return { system, messages: [{ role: 'user', content: user }], maxTokens: 3500, temperature: 0.3, json: true };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, max: number): string =>
  typeof v === 'string' ? cleanMd(v).replace(/^\s*(?:\d+[.)]|unidade \d+[:.-]|lição \d+[:.-])\s*/i, '').replace(/\s+/g, ' ').trim().slice(0, max) : '';

export function parseTopicOutline(raw: unknown, input: TopicInput): TopicOutline {
  if (!isObj(raw)) throw new Error('A resposta não é um objeto JSON.');
  if (raw['valid'] === false) return { title: '', units: [], invalid: str(raw['reason'], 200) || 'tema não reconhecido' };
  const sz = SIZES[input.size];
  const units: TopicOutlineUnit[] = [];
  for (const u of Array.isArray(raw['units']) ? raw['units'] : []) {
    if (!isObj(u)) continue;
    const title = str(u['title'], 90);
    if (!title) continue;
    const lessons: TopicOutlineLesson[] = [];
    for (const l of Array.isArray(u['lessons']) ? u['lessons'] : []) {
      if (!isObj(l)) continue;
      const lt = str(l['title'], 90);
      if (!lt) continue;
      const m = Number(l['minutes']);
      const must = (Array.isArray(l['must']) ? l['must'] : []).map((x) => str(x, 60)).filter((x) => x.length > 2).slice(0, 6);
      lessons.push({ title: lt, goal: str(l['goal'], 400), ...(must.length ? { must } : {}), estMinutes: Number.isFinite(m) ? Math.min(25, Math.max(8, Math.round(m))) : 15 });
    }
    if (!lessons.length) continue;
    const d = Number(u['difficulty']);
    units.push({ title, summary: str(u['summary'], 300), difficulty: (Number.isInteger(d) && d >= 1 && d <= 5 ? d : 2) as Level5, lessons: lessons.slice(0, sz.lessons[1] + 1) });
  }
  if (!units.length) throw new Error('A IA não montou nenhuma lição para este tema.');
  const kept = units.slice(0, sz.units[1] + 1);
  return { title: str(raw['title'], 80) || input.topic.trim().slice(0, 80), units: input.size === 'short' ? fitMinutes(kept, SHORT_TRACK_MINUTES) : kept };
}

/** Encurta a trilha até caber no tempo: primeiro cada lição (mínimo 8 min), depois tira as do fim. */
export function fitMinutes(units: TopicOutlineUnit[], budget: number): TopicOutlineUnit[] {
  const MIN = 8;
  const sum = (us: TopicOutlineUnit[]) => us.reduce((n, u) => n + u.lessons.reduce((a, l) => a + l.estMinutes, 0), 0);
  let out = units.map((u) => ({ ...u, lessons: u.lessons.map((l) => ({ ...l })) }));
  while (out.reduce((n, u) => n + u.lessons.length, 0) * MIN > budget) {
    // Tira da unidade com mais lições (a última, no empate), para cada unidade continuar existindo.
    const most = Math.max(...out.map((u) => u.lessons.length));
    const at = out.map((u) => u.lessons.length).lastIndexOf(most);
    out[at]!.lessons.pop();
    out = out.filter((u) => u.lessons.length);
  }
  const total = sum(out);
  if (total > budget) for (const u of out) for (const l of u.lessons) l.estMinutes = Math.max(MIN, Math.floor((l.estMinutes * budget) / total));
  // O mínimo de 8 pode ter passado um pouco: desconta das maiores.
  for (let over = sum(out) - budget; over > 0; over--) {
    const big = out.flatMap((u) => u.lessons).reduce((a, b) => (b.estMinutes > a.estMinutes ? b : a));
    big.estMinutes--;
  }
  return out;
}

/** Guardado na descrição da trilha: o nível e o foco são usados ao gerar cada lição. */
export function topicDescription(input: TopicInput): string {
  return `Tema escolhido: ${input.topic.trim()} · Nível: ${TOPIC_LEVEL_LABEL[input.level]}${input.focus?.trim() ? ` · Foco: ${input.focus.trim()}` : ''}`;
}

export function topicLevelFromDescription(desc: string): TopicLevel | undefined {
  // O rótulo pode ter mais de uma palavra ("super avançado"): vai até o próximo "·" ou o fim.
  const m = /Nível: ([^·]+?)\s*(?:·|$)/u.exec(desc);
  return (Object.keys(TOPIC_LEVEL_LABEL) as TopicLevel[]).find((k) => TOPIC_LEVEL_LABEL[k] === m?.[1]);
}

export function topicFocusFromDescription(desc: string): string | undefined {
  return /· Foco: (.+)$/.exec(desc)?.[1];
}

/** Título da seção que guarda o objetivo de uma lição ainda não gerada. */
export const TOPIC_GOAL_TITLE = 'O que você vai aprender';
/** Seção com o que a lição tem que citar (some quando a lição é gerada). */
export const TOPIC_MUST_TITLE = 'Não pode faltar';

export function topicOutlineToTrackTree(outline: TopicOutline, opts: { subjectId: string; input: TopicInput; title?: string }): TrackTree {
  const trackId = newId('trk_');
  const units: Unit[] = [];
  const lessons: Lesson[] = [];
  let prev: string | null = null;
  outline.units.forEach((ou, ui) => {
    const unitId = newId('unt_');
    const est = ou.lessons.reduce((s, l) => s + l.estMinutes, 0);
    units.push({
      id: unitId, trackId, ord: ui + 1, title: ou.title, summary: ou.summary, difficulty: ou.difficulty,
      importance: 3, estMinutes: Math.round(est * 1.25), prerequisiteIds: prev ? [prev] : [], sourceRefs: [],
    });
    prev = unitId;
    let ord = 0;
    for (const ol of ou.lessons) {
      lessons.push({
        id: newId('les_'), unitId, ord: ++ord, kind: 'lesson', title: ol.title,
        sections: [
          ...(ol.goal ? [{ kind: 'intro' as const, title: TOPIC_GOAL_TITLE, body: ol.goal }] : []),
          ...(ol.must?.length ? [{ kind: 'tip' as const, title: TOPIC_MUST_TITLE, body: ol.must.join('; ') }] : []),
        ],
        conceptIds: [], estMinutes: ol.estMinutes, status: 'needs_content', origin: 'ai',
      });
    }
    lessons.push({
      id: newId('les_'), unitId, ord: ++ord, kind: 'boss', title: `Desafio final: ${ou.title}`, sections: [], conceptIds: [],
      estMinutes: Math.max(10, Math.round((est * 0.25) / 5) * 5), status: 'ready', origin: 'heuristic',
    });
  });
  return {
    track: {
      id: trackId, subjectId: opts.subjectId, materialId: null, title: opts.title?.trim() || outline.title,
      description: topicDescription(opts.input), status: 'active', origin: 'ai', createdAt: new Date().toISOString(),
    },
    units, concepts: [], lessons, questions: [],
  };
}
