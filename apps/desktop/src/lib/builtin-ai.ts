import { useQuery } from '@tanstack/react-query';
import { AI_ERROR_TEXT, AiError, type AiErrorCode, type AiRequest, type AiResponse } from '@sq/core';
import { cloud, cloudConfigured, useSession } from './cloud';

/**
 * "IA do Study Quest": a IA pronta, sem chave. O pedido vai com o login da pessoa para a função "ia"
 * do servidor, que guarda a chave do Groq e limita o uso por pessoa por dia.
 */
const CODES: AiErrorCode[] = ['login', 'quota', 'rate_limit', 'server', 'timeout', 'bad_request', 'invalid_response', 'network', 'auth'];

export async function builtinChat(request: AiRequest): Promise<AiResponse> {
  if (!cloudConfigured) throw new AiError('not_available', 'A IA do Study Quest não está disponível nesta versão do app.');
  const c = cloud();
  const { data } = await c.auth.getSession();
  if (!data.session) throw new AiError('login', AI_ERROR_TEXT.login);
  const { data: res, error } = await c.functions.invoke<AiResponse>('ia', { body: request });
  if (error) {
    // Erro HTTP da função: o corpo traz { code, message } em português.
    const ctx = (error as { context?: Response }).context;
    let body: { code?: string; message?: string } | null = null;
    if (ctx && typeof ctx.json === 'function') body = await ctx.json().catch(() => null);
    const code = (CODES as string[]).includes(body?.code ?? '') ? (body!.code as AiErrorCode) : ctx ? 'server' : 'network';
    throw new AiError(code, body?.message ?? (ctx ? AI_ERROR_TEXT.server : AI_ERROR_TEXT.network));
  }
  if (!res || typeof res.text !== 'string') throw new AiError('invalid_response', AI_ERROR_TEXT.invalid_response);
  return { text: res.text, tokensIn: res.tokensIn ?? 0, tokensOut: res.tokensOut ?? 0, model: res.model ?? '' };
}

/** Quantas vezes a pessoa usou a IA pronta hoje (dia de Brasília), para mostrar nas configurações. */
export function useBuiltinUsageToday() {
  const { session } = useSession();
  return useQuery({
    queryKey: ['builtin-ai-usage', session?.user.id],
    enabled: !!session,
    queryFn: async () => {
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
      const { data } = await cloud().from('ai_usage_daily').select('requests').eq('day', today).maybeSingle();
      return (data as { requests: number } | null)?.requests ?? 0;
    },
  });
}
