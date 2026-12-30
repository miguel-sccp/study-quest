import { useMemo } from 'react';
import {
  AI_ERROR_TEXT,
  AiError,
  AiRouter,
  BUILTIN_AI_KIND,
  applyGeneratedLesson,
  buildLessonRequest,
  buildTutorRequest,
  connectivityRequest,
  extractJson,
  isLocalAiKind,
  parseGeneratedLesson,
  type AiErrorCode,
  type AiProviderKind,
  type AiProviderRecord,
  type AiRequest,
  type AiResponse,
  type AiTransport,
  type GeneratedLesson,
  type Lesson,
  type LessonGenContext,
  type Question,
  type Repo,
  type TutorTurn,
  TOPIC_GOAL_TITLE,
  TOPIC_MUST_TITLE,
  looksLikeNonsense,
  buildTopicOutlineRequest,
  parseTopicOutline,
  type TopicInput,
  type TopicOutline,
  topicFocusFromDescription,
  topicLevelFromDescription,
  buildPlacementRequest,
  parsePlacementTest,
  type PlacementInput,
  type PlacementQuestion,
} from '@sq/core';
import { isTauri } from '../platform/env';
import { builtinChat } from './builtin-ai';
import { useApp } from './app';
import { isPremiumNow } from './premium';
import { t, tk } from './i18n';
import { inUserLang } from './aiLang';
export { inUserLang } from './aiLang';

/**
 * The ready-made "IA do Study Quest" runs everywhere (also in the browser): it goes through our server.
 * Your own AI (API keys, Ollama, LM Studio) runs only in the downloaded app: keys stay in the OS
 * credential store and calls go out from Rust, never from a web page.
 */
export const aiSupported = true;
export const ownAiSupported = isTauri;

async function tauriInvoke<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  try {
    return await invoke<T>(cmd, args);
  } catch (e) {
    const x = (e ?? {}) as { code?: string; message?: string };
    throw new AiError((x.code ?? 'network') as AiErrorCode, x.message ?? String(e));
  }
}

const transport: AiTransport = async (target, request) => {
  if (target.kind === BUILTIN_AI_KIND) return builtinChat(request);
  if (!ownAiSupported) throw new AiError('not_available', AI_ERROR_TEXT.not_available);
  return tauriInvoke<AiResponse>('ai_chat', { target, request });
};

export function useAi(): AiRouter {
  const { repo } = useApp();
  // Sua própria IA (chave de API, Ollama, LM Studio) é recurso do Premium; a IA do Study Quest vale para todos.
  return useMemo(() => new AiRouter(repo, transport, undefined, (p) => p.kind === BUILTIN_AI_KIND || (ownAiSupported && isPremiumNow())), [repo]);
}

export interface ProviderKindInfo {
  kind: AiProviderKind;
  label: string;
  /** Suggestions shown before the provider's real list is loaded; the first one is recommended. */
  models: string[];
  keyHint: string;
  /** 'optional' for servers on this computer, which usually have no key. */
  key: 'required' | 'optional';
  /** Default address when the student can choose it (OpenAI-compatible and local servers). */
  baseUrl?: string;
  help?: string;
}

export const PROVIDER_KINDS: ProviderKindInfo[] = [
  { kind: 'openai', label: tk('OpenAI ou compatível'), models: ['gpt-4o-mini', 'gpt-4o'], keyHint: 'sk-…', key: 'required', baseUrl: 'https://api.openai.com/v1' },
  { kind: 'anthropic', label: 'Anthropic (Claude)', models: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5'], keyHint: 'sk-ant-…', key: 'required' },
  { kind: 'gemini', label: 'Google Gemini', models: ['gemini-2.5-flash', 'gemini-2.5-pro'], keyHint: 'AIza…', key: 'required' },
  {
    kind: 'groq', label: 'Groq', models: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant'], keyHint: 'gsk_…', key: 'required',
    help: tk('Crie a chave grátis em console.groq.com → API Keys. O plano gratuito tem limite de pedidos por minuto e por dia; ao atingir, o próximo provedor da lista é usado.'),
  },
  {
    kind: 'ollama', label: tk('Ollama (local)'), models: ['qwen2.5:7b', 'llama3.1:8b', 'gemma3:12b'], keyHint: tk('normalmente vazio'), key: 'optional', baseUrl: 'http://localhost:11434/v1',
    help: tk('Roda no seu computador, sem custo e sem enviar o material para a internet. Instale em ollama.com e baixe um modelo (ex.: ollama pull qwen2.5:7b). Modelos pequenos podem errar mais e levar alguns minutos por lição.'),
  },
  {
    kind: 'lmstudio', label: tk('LM Studio (local)'), models: ['qwen2.5-7b-instruct', 'llama-3.1-8b-instruct'], keyHint: tk('normalmente vazio'), key: 'optional', baseUrl: 'http://localhost:1234/v1',
    help: tk('Roda no seu computador, sem custo e sem enviar o material para a internet. No LM Studio, carregue um modelo e ligue o servidor local (aba Developer → Start Server). Use como modelo o identificador mostrado lá.'),
  },
];

/** Models the provider offers right now (uses the key just typed, or the saved one). */
export const listModels = (q: { providerId?: string | null; kind: AiProviderKind; baseUrl?: string | null; apiKey?: string | null }) =>
  tauriInvoke<string[]>('ai_list_models', { query: { providerId: q.providerId ?? null, kind: q.kind, baseUrl: q.baseUrl || null, apiKey: q.apiKey?.trim() || null } });

const version = (id: string) => (/(\d+(?:[.-]\d+)?)/.exec(id)?.[1] ?? '0').replace('-', '.');
/** Parameter count in billions from names like "qwen2.5:14b" or "llama-3.1-8b-instruct". */
const paramsB = (id: string) => Number(/(?:^|[:\-_/])(\d+(?:\.\d+)?)b(?:$|[-_:.])/i.exec(id)?.[1] ?? 0);
const byVersionDesc = (a: string, b: string) => Number.parseFloat(version(b)) - Number.parseFloat(version(a)) || b.localeCompare(a);

/**
 * The strongest model of the list that makes sense to suggest: the student can still pick any other.
 * Local servers: the biggest model installed. Cloud: the provider's flagship that writes good lessons.
 */
export function recommendedModel(kind: AiProviderKind, models: string[]): string | null {
  if (!models.length) return null;
  const firstMatch = (...res: RegExp[]) => {
    for (const re of res) {
      const hits = models.filter((m) => re.test(m)).sort(byVersionDesc);
      if (hits.length) return hits[0]!;
    }
    return null;
  };
  switch (kind) {
    case 'ollama':
    case 'lmstudio': {
      // On a normal PC (CPU or small GPU) models above ~8B take many minutes per lesson.
      const sized = [...models].sort((a, b) => paramsB(b) - paramsB(a));
      return sized.find((m) => paramsB(m) > 0 && paramsB(m) <= 8.5) ?? sized.filter((m) => paramsB(m) > 0).at(-1) ?? models[0]!;
    }
    case 'groq':
      return firstMatch(/^openai\/gpt-oss-120b$/, /kimi-k2/, /^qwen\/qwen3/, /llama-4-maverick/, /gpt-oss-20b/, /70b/) ?? models[0]!;
    case 'anthropic':
      return firstMatch(/^claude-sonnet/, /^claude-opus/, /sonnet/) ?? models[0]!;
    case 'gemini':
      return firstMatch(/^gemini-[\d.]+-pro$/, /^gemini-[\d.]+-pro(?!.*(?:tts|image|exp))/, /^gemini-[\d.]+-flash$/) ?? models[0]!;
    case 'openai':
      return firstMatch(/^gpt-\d+(?:\.\d+)?$/, /^gpt-\d+(?:\.\d+)?-mini$/, /^gpt-4o$/) ?? models[0]!;
    default:
      return models[0]!;
  }
}

export const providerKind = (kind: string) => PROVIDER_KINDS.find((k) => k.kind === kind);

export const secrets = {
  set: (providerId: string, kind: AiProviderKind, apiKey: string, baseUrl: string | null) =>
    tauriInvoke<void>('ai_secret_set', { providerId, kind, apiKey, baseUrl }),
  status: (providerId: string) =>
    ownAiSupported ? tauriInvoke<{ hasKey: boolean; baseUrl: string | null }>('ai_secret_status', { providerId }) : Promise.resolve({ hasKey: false, baseUrl: null }),
  remove: (providerId: string) => (ownAiSupported ? tauriInvoke<void>('ai_secret_delete', { providerId }) : Promise.resolve()),
};

export async function testProvider(router: AiRouter, p: AiProviderRecord): Promise<{ ms: number; model: string }> {
  const t0 = performance.now();
  const r = await router.chat('connectivity', connectivityRequest(), { providers: [p] });
  return { ms: Math.round(performance.now() - t0), model: r.model };
}

export function aiErrorText(e: unknown): string {
  // O motivo técnico serve para a IA tentar de novo, e não para o aluno.
  if (e instanceof AiError && e.message.includes('A lição gerada veio incompleta')) return t('A IA mandou uma lição incompleta. Espere um minuto e tente de novo.');
  if (e instanceof AiError) {
    const attempts = (e as AiError & { attempts?: { providerName: string; message: string }[] }).attempts;
    if (attempts && attempts.length > 1) return attempts.map((a) => `${a.providerName}: ${t(a.message)}`).join('\n');
    return t(e.message || AI_ERROR_TEXT[e.code]);
  }
  return String((e as Error)?.message ?? e);
}

/** What will be sent for a lesson, so the student can confirm before anything leaves the computer. */
export async function lessonGenContext(repo: Repo, lessonId: string): Promise<LessonGenContext> {
  const lesson = await repo.getLesson(lessonId);
  if (!lesson) throw new Error('Lição não encontrada.');
  const unit = await repo.getUnit(lesson.unitId);
  if (!unit) throw new Error('Unidade não encontrada.');
  const tree = await repo.getTrackTree(unit.trackId);
  const src = lesson.sections.filter((s) => s.kind === 'source_text');
  const pages = new Set<number>();
  const parts: string[] = [];
  for (const s of src) {
    const m = /p\. (\d+)(?:[–-](\d+))?/.exec(s.title ?? '');
    const from = s.sourceRefs?.[0]?.page ?? (m ? Number(m[1]) : undefined);
    const to = m?.[2] ? Number(m[2]) : from;
    if (from != null && to != null) for (let p = from; p <= to; p++) pages.add(p);
    parts.push(from != null ? `[p. ${from}] ${s.body}` : s.body);
  }
  if (!parts.join('').trim()) {
    // Trilha de matéria e tema (sem material): a IA ensina a partir do objetivo da lição.
    if (tree && !tree.track.materialId) {
      const subject = (await repo.listSubjects()).find((x) => x.id === tree.track.subjectId);
      const goal = lesson.sections.find((s) => s.title === TOPIC_GOAL_TITLE)?.body ?? '';
      const must = (lesson.sections.find((s) => s.title === TOPIC_MUST_TITLE)?.body ?? '').split(';').map((x) => x.trim()).filter(Boolean);
      return {
        trackId: unit.trackId,
        trackTitle: tree.track.title,
        unitTitle: unit.title,
        lesson,
        sourceText: '',
        materialId: null,
        pages: [],
        existingConcepts: tree.concepts.filter((c) => c.unitId === unit.id),
        level: topicLevelFromDescription(tree.track.description),
        topic: { subject: subject?.name ?? '', goal, focus: topicFocusFromDescription(tree.track.description), ...(must.length ? { must } : {}) },
      };
    }
    throw new Error('Esta lição não tem texto do material para servir de base.');
  }
  return {
    trackId: unit.trackId,
    trackTitle: tree?.track.title ?? '',
    unitTitle: unit.title,
    lesson,
    sourceText: parts.join('\n\n'),
    materialId: tree?.track.materialId ?? src[0]?.sourceRefs?.[0]?.materialId ?? null,
    pages: [...pages],
    existingConcepts: (tree?.concepts ?? []).filter((c) => c.unitId === unit.id),
  };
}

export async function generateLesson(repo: Repo, router: AiRouter, ctx: LessonGenContext): Promise<{ lesson: Lesson; generated: GeneratedLesson; providerName: string; costUsd: number }> {
  const attempt = (retryProblems?: string[]) => {
    // Trilha por matéria e tema (sem material): a lição sai no idioma do aluno. Com material importado,
    // a lição segue a língua do material (o texto original fica junto dela).
    const lang = (r: AiRequest) => (ctx.materialId == null && ctx.topic ? inUserLang(r) : r);
    const full = lang(buildLessonRequest(ctx, { retryProblems }));
    const compact = lang(buildLessonRequest(ctx, { compact: true, retryProblems }));
    // requestFor roda logo antes de cada provedor: guarda se o pedido foi o curto (IA no computador).
    let isCompact = false;
    return router.chat('lesson', full, {
      parse: (r) => parseGeneratedLesson(extractJson(r.text), ctx, { compact: isCompact, lenient: !!retryProblems }),
      requestFor: (p) => ((isCompact = isLocalAiKind(p.kind)) ? compact : full),
    });
  };
  let res;
  try {
    res = await attempt();
  } catch (e) {
    // Lição vazia, sem sentido ou cortada: tenta mais uma vez (só uma, para não gastar a cota),
    // dizendo à IA o que faltou.
    if (!(e instanceof AiError) || e.code !== 'invalid_response') throw e;
    res = await attempt(problemsFrom(e));
  }
  const g = res.value;
  const lesson = applyGeneratedLesson(ctx.lesson, g);
  await repo.saveGeneratedUnitContent(ctx.lesson.unitId, { lessons: [lesson], concepts: g.newConcepts, questions: g.questions });
  return { lesson, generated: g, providerName: res.providerName, costUsd: res.costUsd };
}

/** O que deu errado na tentativa anterior, em frases curtas para o novo pedido. */
function problemsFrom(e: AiError): string[] {
  const attempts = (e as AiError & { attempts?: { message: string }[] }).attempts ?? [{ message: e.message }];
  const out = attempts
    .map((a) => a.message.replace(AI_ERROR_TEXT.invalid_response, '').replace(/^\s*A lição gerada veio incompleta:\s*/, '').replace(/\.$/, '').trim())
    .filter(Boolean);
  return out.length ? [...new Set(out)].slice(0, 3) : ['a resposta não era uma lição completa em JSON válido'];
}

export async function explainMistake(router: AiRouter, opts: { q: Question; given: string; feedback: string[]; sourceExcerpt?: string; history?: TutorTurn[]; followUp?: string }): Promise<string> {
  const r = await router.chat('tutor', inUserLang(buildTutorRequest(opts), 'Termos técnicos podem aparecer também em português entre parênteses.'));
  return r.text.replace(/<\/?[a-z][^>]*>/gi, '');
}

/** Tema que não dá para estudar ("asdfgh"): para antes de gastar um pedido de IA ou de criar uma trilha qualquer. */
export class TopicNotUnderstoodError extends Error {
  constructor() {
    super(t('Não entendi esse tema. Escreva o assunto que você quer estudar, por exemplo "Revolução Francesa" ou "Frações".'));
  }
}
function checkTopic(topic: string) {
  if (looksLikeNonsense(topic)) throw new TopicNotUnderstoodError();
}

/** Estudar por matéria e tema: a IA monta o sumário (unidades e lições); as lições são geradas ao abrir. */
export async function outlineTopic(router: AiRouter, input: TopicInput): Promise<{ outline: TopicOutline; providerName: string }> {
  checkTopic(input.topic);
  const req = inUserLang(buildTopicOutlineRequest(input), 'Os títulos das unidades e lições também vão nesse idioma.');
  const res = await router.chat('outline', req, { parse: (r) => parseTopicOutline(extractJson(r.text), input) });
  if (res.value.invalid) throw new TopicNotUnderstoodError();
  return { outline: res.value, providerName: res.providerName };
}

/** "Me testa primeiro": 1 pedido de IA com ~5 questões de múltipla escolha para achar o nível. */
export async function placementTest(router: AiRouter, input: PlacementInput): Promise<PlacementQuestion[]> {
  checkTopic(input.topic);
  const res = await router.chat('placement', inUserLang(buildPlacementRequest(input)), {
    parse: (r) => {
      const raw = extractJson(r.text);
      return (raw as { valid?: unknown }).valid === false ? null : parsePlacementTest(raw, { rng: Math.random });
    },
  });
  if (!res.value) throw new TopicNotUnderstoodError();
  return res.value;
}
