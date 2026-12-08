import { useMemo } from 'react';
import {
  AI_ERROR_TEXT,
  AiError,
  AiRouter,
  applyGeneratedLesson,
  buildLessonRequest,
  buildTutorRequest,
  connectivityRequest,
  extractJson,
  parseGeneratedLesson,
  type AiErrorCode,
  type AiProviderKind,
  type AiProviderRecord,
  type AiResponse,
  type AiTransport,
  type GeneratedLesson,
  type Lesson,
  type LessonGenContext,
  type Question,
  type Repo,
} from '@sq/core';
import { isTauri } from '../platform/env';
import { useApp } from './app';

/** AI runs only in the desktop app: keys stay in the OS credential store, calls go out from Rust. */
export const aiSupported = isTauri;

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
  if (!aiSupported) throw new AiError('not_available', AI_ERROR_TEXT.not_available);
  return tauriInvoke<AiResponse>('ai_chat', { target, request });
};

export function useAi(): AiRouter {
  const { repo } = useApp();
  return useMemo(() => new AiRouter(repo, transport), [repo]);
}

export interface ProviderKindInfo {
  kind: AiProviderKind;
  label: string;
  models: string[];
  keyHint: string;
  /** 'optional' for servers on this computer, which usually have no key. */
  key: 'required' | 'optional';
  /** Default address when the student can choose it (OpenAI-compatible and local servers). */
  baseUrl?: string;
  help?: string;
}

export const PROVIDER_KINDS: ProviderKindInfo[] = [
  { kind: 'openai', label: 'OpenAI ou compatível', models: ['gpt-4o-mini', 'gpt-4o'], keyHint: 'sk-…', key: 'required', baseUrl: 'https://api.openai.com/v1' },
  { kind: 'anthropic', label: 'Anthropic (Claude)', models: ['claude-sonnet-5-5', 'claude-haiku-5-5'], keyHint: 'sk-ant-…', key: 'required' },
  { kind: 'gemini', label: 'Google Gemini', models: ['gemini-2.5-flash', 'gemini-2.5-pro'], keyHint: 'AIza…', key: 'required' },
  {
    kind: 'groq', label: 'Groq', models: ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'llama-3.1-8b-instant'], keyHint: 'gsk_…', key: 'required',
    help: 'Crie a chave grátis em console.groq.com → API Keys. O plano gratuito tem limite de pedidos por minuto e por dia; ao atingir, o próximo provedor da lista é usado.',
  },
  {
    kind: 'ollama', label: 'Ollama (local)', models: ['llama3.1:8b', 'qwen2.5:7b', 'gemma3:12b'], keyHint: 'normalmente vazio', key: 'optional', baseUrl: 'http://localhost:11434/v1',
    help: 'Roda no seu computador, sem custo e sem enviar o material para a internet. Instale em ollama.com e baixe um modelo (ex.: ollama pull qwen2.5:7b). Modelos pequenos podem errar mais e levar alguns minutos por lição.',
  },
  {
    kind: 'lmstudio', label: 'LM Studio (local)', models: ['qwen2.5-7b-instruct', 'llama-3.1-8b-instruct'], keyHint: 'normalmente vazio', key: 'optional', baseUrl: 'http://localhost:1234/v1',
    help: 'Roda no seu computador, sem custo e sem enviar o material para a internet. No LM Studio, carregue um modelo e ligue o servidor local (aba Developer → Start Server). Use como modelo o identificador mostrado lá.',
  },
];

export const providerKind = (kind: string) => PROVIDER_KINDS.find((k) => k.kind === kind);

export const secrets = {
  set: (providerId: string, kind: AiProviderKind, apiKey: string, baseUrl: string | null) =>
    tauriInvoke<void>('ai_secret_set', { providerId, kind, apiKey, baseUrl }),
  status: (providerId: string) =>
    aiSupported ? tauriInvoke<{ hasKey: boolean; baseUrl: string | null }>('ai_secret_status', { providerId }) : Promise.resolve({ hasKey: false, baseUrl: null }),
  remove: (providerId: string) => (aiSupported ? tauriInvoke<void>('ai_secret_delete', { providerId }) : Promise.resolve()),
};

export async function testProvider(router: AiRouter, p: AiProviderRecord): Promise<{ ms: number; model: string }> {
  const t0 = performance.now();
  const r = await router.chat('connectivity', connectivityRequest(), { providers: [p] });
  return { ms: Math.round(performance.now() - t0), model: r.model };
}

export function aiErrorText(e: unknown): string {
  if (e instanceof AiError) {
    const attempts = (e as AiError & { attempts?: { providerName: string; message: string }[] }).attempts;
    if (attempts && attempts.length > 1) return attempts.map((a) => `${a.providerName}: ${a.message}`).join('\n');
    return e.message || AI_ERROR_TEXT[e.code];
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
  if (!parts.join('').trim()) throw new Error('Esta lição não tem texto do material para servir de base.');
  return {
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
  const res = await router.chat('lesson', buildLessonRequest(ctx), { parse: (r) => parseGeneratedLesson(extractJson(r.text), ctx) });
  const g = res.value;
  const lesson = applyGeneratedLesson(ctx.lesson, g);
  await repo.saveGeneratedUnitContent(ctx.lesson.unitId, { lessons: [lesson], concepts: g.newConcepts, questions: g.questions });
  return { lesson, generated: g, providerName: res.providerName, costUsd: res.costUsd };
}

export async function explainMistake(router: AiRouter, opts: { q: Question; given: string; feedback: string[]; sourceExcerpt?: string; followUp?: string }): Promise<string> {
  const r = await router.chat('tutor', buildTutorRequest(opts));
  return r.text.replace(/<\/?[a-z][^>]*>/gi, '');
}
