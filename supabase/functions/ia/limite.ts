// O modelo reserva do Groq aceita 8.000 tokens por minuto, e o Groq soma o texto do pedido com o máximo de
// resposta. A lição pede até 7.000 de resposta, então ela nunca cabia no reserva e voltava com erro 413.
export const FALLBACK_TPM = 8_000;
const MIN_OUT = 1_000;

/** Tokens do pedido, contados para mais: em português dá uns 4 caracteres por token. */
export const promptTokens = (chars: number) => Math.ceil(chars / 3.5) + 100;

/** Máximo de resposta que ainda cabe no reserva. null = o pedido sozinho já não cabe. */
export function fallbackMaxTokens(chars: number, wanted: number, limit = FALLBACK_TPM): number | null {
  const room = limit - promptTokens(chars);
  return room < Math.min(MIN_OUT, wanted) ? null : Math.min(wanted, room);
}

/** 413 "Request too large ... tokens per minute" é limite de uso, e não pedido errado. */
export const isBusy = (status: number) => status === 429 || status === 413;

/**
 * Às vezes a IA escreve um JSON com erro pequeno (uma barra de fórmula sem escape) e o Groq recusa a resposta
 * inteira com 400 "json_validate_failed", mandando junto o texto que ela escreveu. O app sabe consertar isso.
 * null = o erro é outro. '' = o texto veio cortado ou vazio, e só pedindo de novo.
 */
export function refusedJson(data: unknown): string | null {
  const e = (data as { error?: { code?: unknown; failed_generation?: unknown } } | null)?.error;
  if (e?.code !== 'json_validate_failed') return null;
  const text = typeof e.failed_generation === 'string' ? e.failed_generation.trim() : '';
  return text.startsWith('{') && text.endsWith('}') ? text : '';
}
