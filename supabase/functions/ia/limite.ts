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
