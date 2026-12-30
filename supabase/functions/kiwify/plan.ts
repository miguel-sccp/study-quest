// Regras puras do webhook da Kiwify (sem Deno), para o teste do app (apps/desktop/src/lib/kiwify.test.ts) usar.
// Plano: produto com "professor" no nome vira plano 'professor'; o resto vira 'premium'.

const DAY = 86_400_000;
const GRACE_DAYS = 3; // folga para o pagamento da renovação cair

export type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function date(v: unknown): number | null {
  const t = typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? t : null;
}

/** Até quando vale o acesso pago nesta compra/renovação. */
export function accessUntil(e: Json, now = Date.now()): number {
  const explicit = date(e.customer_access?.access_until) ?? date(e.Subscription?.next_payment);
  if (explicit && explicit > now) return explicit + GRACE_DAYS * DAY;
  const freq = String(e.Subscription?.plan?.frequency ?? e.plan?.frequency ?? '').toLowerCase();
  const days = /annual|year|anual/.test(freq) ? 366 : /semi/.test(freq) ? 183 : /quarter|trimes/.test(freq) ? 92 : 31;
  return now + (days + GRACE_DAYS) * DAY;
}

export function planOf(e: Json): 'premium' | 'professor' {
  const name = [e.Product?.product_name, e.Product?.name, e.Subscription?.plan?.name, e.plan?.name].filter(Boolean).join(' ');
  return /professor/i.test(name) ? 'professor' : 'premium';
}
